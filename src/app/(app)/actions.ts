"use server";

import { eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { audioChunks, meetings, type MeetingOptions } from "@/db/schema";
import { WHISPER_MODELS } from "@/lib/groq";
import { deleteMeetingAudio, setStep } from "@/lib/pipeline";
import { requireSession } from "@/lib/session";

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

  const update: Partial<typeof meetings.$inferInsert> = { status: "processing", durationSec: stat.dur, error: null };
  if (patch) {
    const c = clean(patch);
    Object.assign(update, { ...c, title: c.title || undefined });
    if (!c.title) delete update.title;
  }
  await db.update(meetings).set(update).where(eq(meetings.id, meetingId));
  await setStep(meetingId, "convert", "done", convertDetail ?? `${stat.n} potongan`);
  await setStep(meetingId, "transcribe", "pending", null);
  await setStep(meetingId, "cleanup", "pending", null);
  revalidatePath("/", "layout");
}

/** Ulangi transkripsi setelah gagal (selama audio masih tersimpan). */
export async function retryMeeting(meetingId: string) {
  await requireSession();
  await db
    .update(audioChunks)
    .set({ status: "uploaded", attempts: 0, error: null })
    .where(sql`${audioChunks.meetingId} = ${meetingId} AND ${audioChunks.status} = 'error'`);
  await db.update(meetings).set({ status: "processing", error: null }).where(eq(meetings.id, meetingId));
  await setStep(meetingId, "transcribe", "pending", null);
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
