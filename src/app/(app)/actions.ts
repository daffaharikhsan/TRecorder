"use server";

import { and, eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/db";
import {
  actionItems,
  audioChunks,
  decisions,
  documents,
  meetings,
  minutes,
  participants,
  processingSteps,
  segments,
  topics,
  type MeetingOptions,
} from "@/db/schema";
import { WHISPER_MODELS } from "@/lib/groq";
import { LLM_STEPS, deleteMeetingAudio, setStep, type LlmStep } from "@/lib/pipeline";
import { requireSession } from "@/lib/session";
import { tryStartProcessing } from "@/lib/start-processing";

export type MeetingInput = {
  title: string;
  context: string;
  glossary: string[];
  language: string; // "" = otomatis
  whisperModel: string;
  options: Omit<MeetingOptions, "autoTitle">;
};

const UUID = /^[0-9a-f-]{36}$/;

function clean(input: MeetingInput) {
  const title = input.title.trim().slice(0, 200);
  return {
    title,
    context: input.context.trim().slice(0, 4000) || null,
    glossary: input.glossary.map((t) => t.trim()).filter(Boolean).join(", ").slice(0, 2000) || null,
    language: /^[a-z]{2,3}$/.test(input.language) ? input.language : null,
    whisperModel: (WHISPER_MODELS as readonly string[]).includes(input.whisperModel) ? input.whisperModel : WHISPER_MODELS[0],
    options: {
      tidy: !!input.options.tidy,
      minutes: !!input.options.minutes,
      minutesLang: input.options.minutesLang === "English" ? "English" : "Indonesia",
      speakers: !!input.options.speakers,
      translateTo: input.options.translateTo?.slice(0, 40) || null,
      autoTitle: !title,
      bestWhisperOnly: !!input.options.bestWhisperOnly,
    } satisfies MeetingOptions,
  };
}

function defaultTitle(source: "upload" | "record", sourceName?: string) {
  if (source === "upload" && sourceName) return sourceName.replace(/\.[^.]+$/, "").slice(0, 200);
  const d = new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Jakarta",
  }).format(new Date());
  return `Rekaman ${d}`;
}

export async function createMeeting(input: MeetingInput & { source: "upload" | "record"; sourceName?: string }) {
  await requireSession();
  const c = clean(input);
  const [row] = await db
    .insert(meetings)
    .values({
      ...c,
      title: c.title || defaultTitle(input.source, input.sourceName),
      source: input.source,
      sourceName: input.sourceName?.slice(0, 255) ?? null,
      recordedAt: new Date(),
      status: "uploading",
    })
    .returning({ id: meetings.id });
  revalidatePath("/", "layout");
  return row.id;
}

export async function registerChunk(input: {
  meetingId: string;
  idx: number;
  blobUrl: string;
  startSec: number;
  durationSec: number;
  speechRegions: [number, number][];
}) {
  await requireSession();
  const url = new URL(input.blobUrl);
  if (!UUID.test(input.meetingId) || !url.hostname.endsWith(".blob.vercel-storage.com") || !url.pathname.startsWith(`/meetings/${input.meetingId}/`)) {
    throw new Error("Data potongan tidak valid");
  }
  // Potongan hanya boleh ditambahkan selama fase unggah (unggah ulang yang telat tidak
  // boleh membuat potongan baru setelah transkrip selesai & audio dibersihkan).
  const meeting = await db.query.meetings.findFirst({ where: eq(meetings.id, input.meetingId), columns: { status: true } });
  if (meeting?.status !== "uploading") throw new Error("Rapat ini sudah tidak menerima audio");
  const values = {
    meetingId: input.meetingId,
    idx: Math.floor(input.idx),
    blobUrl: input.blobUrl,
    startSec: input.startSec,
    durationSec: input.durationSec,
    speechRegions: input.speechRegions,
    status: "uploaded" as const,
  };
  await db
    .insert(audioChunks)
    .values(values)
    .onConflictDoUpdate({ target: [audioChunks.meetingId, audioChunks.idx], set: values });
}

/** Tutup fase unggah lalu mulai antrean proses. `patch` = isian form terbaru (untuk rekaman). */
export async function finalizeUpload(meetingId: string, convertDetail?: string, patch?: MeetingInput) {
  await requireSession();
  const [stat] = await db
    .select({ n: sql<number>`count(*)::int`, dur: sql<number>`coalesce(max(${audioChunks.startSec} + ${audioChunks.durationSec}), 0)` })
    .from(audioChunks)
    .where(eq(audioChunks.meetingId, meetingId));
  if (!stat?.n) throw new Error("Belum ada audio yang terunggah");
  const meeting = await db.query.meetings.findFirst({ where: eq(meetings.id, meetingId), columns: { status: true, options: true } });
  if (!meeting) throw new Error("Rapat tidak ditemukan");
  if (meeting.status !== "uploading") return; // sudah difinalisasi (klik ganda / tab lain)

  const update: Partial<typeof meetings.$inferInsert> = { status: "processing", durationSec: stat.dur, error: null };
  if (patch) {
    const c = clean(patch);
    Object.assign(update, { ...c, title: c.title || undefined });
    if (!c.title) delete update.title;
  }
  const options = update.options ?? meeting.options;
  // Langkah dijadwalkan dulu, status "processing" paling akhir → pipeline tidak pernah
  // melihat rapat yang sedang diproses tanpa daftar langkah.
  await setStep(meetingId, "convert", "done", convertDetail ?? `${stat.n} potongan`);
  await setStep(meetingId, "transcribe", "pending", null);
  await setStep(meetingId, "cleanup", "pending", null);
  await queueLlmSteps(meetingId, {
    speakers: options.speakers,
    tidy: options.tidy,
    minutes: options.minutes,
    translate: !!options.translateTo,
  });
  await db.update(meetings).set(update).where(and(eq(meetings.id, meetingId), eq(meetings.status, "uploading")));
  await tryStartProcessing(meetingId);
  revalidatePath("/", "layout");
}

/** Query penjadwalan langkah LLM yang dipilih (status pending, progres dikosongkan); null bila tidak ada. */
function queueLlmSteps(meetingId: string, which: Record<LlmStep, boolean>) {
  const rows = LLM_STEPS.filter((s) => which[s]).map((step) => ({
    meetingId,
    step,
    status: "pending" as const,
    detail: null,
    state: null,
    claimedAt: null,
    startedAt: null,
    finishedAt: null,
  }));
  if (!rows.length) return null;
  return db
    .insert(processingSteps)
    .values(rows)
    .onConflictDoUpdate({
      target: [processingSteps.meetingId, processingSteps.step],
      set: {
        status: sql`excluded.status`,
        detail: null,
        state: null,
        claimedAt: null,
        startedAt: null,
        finishedAt: null,
      },
    });
}

export type ReprocessInput = {
  steps: Record<LlmStep, boolean>;
  context: string;
  glossary: string[];
  minutesLang: string;
  translateTo: string;
};

/** Jalankan ulang langkah LLM yang dipilih memakai transkrip yang sudah ada (audio sudah dihapus). */
export async function reprocessMeeting(meetingId: string, input: ReprocessInput) {
  await requireSession();
  const meeting = await db.query.meetings.findFirst({ where: eq(meetings.id, meetingId) });
  if (!meeting) throw new Error("Rapat tidak ditemukan");
  if (meeting.status === "processing" || meeting.status === "uploading") throw new Error("Rapat masih diproses");
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(segments).where(eq(segments.meetingId, meetingId));
  if (!n) throw new Error("Belum ada transkrip untuk diproses ulang");

  const steps = { ...input.steps, translate: input.steps.translate && !!input.translateTo };
  if (!Object.values(steps).some(Boolean)) throw new Error("Pilih minimal satu hasil");

  const options: MeetingOptions = {
    ...meeting.options,
    ...(steps.speakers && { speakers: true }),
    ...(steps.tidy && { tidy: true }),
    ...(steps.minutes && { minutes: true }),
    minutesLang: input.minutesLang === "English" ? "English" : "Indonesia",
    translateTo: steps.translate ? input.translateTo.slice(0, 40) : meeting.options.translateTo,
  };
  const ops = [];
  if (steps.speakers) {
    ops.push(db.update(segments).set({ speakerLabel: null }).where(eq(segments.meetingId, meetingId)));
    ops.push(db.delete(participants).where(eq(participants.meetingId, meetingId)));
  }
  if (steps.tidy) ops.push(db.delete(documents).where(and(eq(documents.meetingId, meetingId), eq(documents.kind, "tidy"))));
  if (steps.translate) ops.push(db.delete(documents).where(and(eq(documents.meetingId, meetingId), eq(documents.kind, "translation"))));
  if (steps.minutes) {
    ops.push(db.delete(minutes).where(eq(minutes.meetingId, meetingId)));
    ops.push(db.delete(topics).where(eq(topics.meetingId, meetingId)));
    ops.push(db.delete(decisions).where(eq(decisions.meetingId, meetingId)));
    ops.push(db.delete(actionItems).where(eq(actionItems.meetingId, meetingId)));
  }
  // Langkah dijadwalkan dalam batch yang sama (atomik) agar pipeline yang
  // kebetulan berjalan tidak melihat rapat "processing" tanpa langkah lalu menandainya selesai.
  const queue = queueLlmSteps(meetingId, steps);
  if (queue) ops.push(queue);
  ops.push(
    db
      .update(meetings)
      .set({
        status: "processing",
        error: null,
        options,
        context: input.context.trim().slice(0, 4000) || null,
        glossary: input.glossary.map((t) => t.trim()).filter(Boolean).join(", ").slice(0, 2000) || null,
      })
      .where(eq(meetings.id, meetingId)),
  );
  await db.batch(ops as [(typeof ops)[number], ...(typeof ops)[number][]]);
  await tryStartProcessing(meetingId);
  revalidatePath("/", "layout");
}

export async function toggleActionItem(id: number, done: boolean) {
  await requireSession();
  await db.update(actionItems).set({ done }).where(eq(actionItems.id, id));
  revalidatePath("/", "layout");
}

/** Ulangi transkripsi setelah gagal (selama audio masih tersimpan). */
export async function retryMeeting(meetingId: string) {
  await requireSession();
  await db
    .update(audioChunks)
    .set({ status: "uploaded", attempts: 0, error: null })
    .where(sql`${audioChunks.meetingId} = ${meetingId} AND ${audioChunks.status} = 'error'`);
  await setStep(meetingId, "transcribe", "pending", null);
  await db.update(meetings).set({ status: "processing", error: null }).where(eq(meetings.id, meetingId));
  await tryStartProcessing(meetingId);
  revalidatePath("/", "layout");
}

export async function renameMeeting(meetingId: string, title: string) {
  await requireSession();
  const t = title.trim().slice(0, 200);
  if (!t) return;
  await db
    .update(meetings)
    .set({ title: t, options: sql`${meetings.options} || '{"autoTitle": false}'::jsonb` })
    .where(eq(meetings.id, meetingId));
  revalidatePath("/", "layout");
}

export async function deleteMeeting(meetingId: string) {
  await requireSession();
  await deleteMeetingAudio(meetingId);
  await db.delete(meetings).where(eq(meetings.id, meetingId));
  revalidatePath("/", "layout");
  redirect("/");
}
