"use server";

import { and, eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { audioChunks, meetings, type MeetingOptions } from "@/db/schema";
import { requireSession } from "@/features/auth/server/require-session";
import { cleanInput } from "@/features/meetings/server/meeting-input";
import type { MeetingInput } from "@/features/meetings/types";
import { queueLlmSteps } from "@/features/processing/steps/queue-llm-steps";
import { setStep } from "@/features/processing/steps/set-step";
import { tryStartProcessing } from "@/features/processing/workflow/start-processing";

async function uploadedAudio(meetingId: string) {
  const [stat] = await db
    .select({ n: sql<number>`count(*)::int`, dur: sql<number>`coalesce(max(${audioChunks.startSec} + ${audioChunks.durationSec}), 0)` })
    .from(audioChunks)
    .where(eq(audioChunks.meetingId, meetingId));
  return stat;
}

/** Isian form terbaru; judul kosong tidak menimpa judul yang sudah ada. */
function patchValues(patch?: MeetingInput) {
  if (!patch) return {};
  const { title, ...rest } = cleanInput(patch);
  return title ? { ...rest, title } : rest;
}

async function queueSteps(meetingId: string, options: MeetingOptions, convertDetail: string) {
  await setStep(meetingId, "convert", "done", convertDetail);
  await setStep(meetingId, "transcribe", "pending", null);
  await setStep(meetingId, "cleanup", "pending", null);
  await queueLlmSteps(meetingId, {
    speakers: options.speakers,
    tidy: options.tidy,
    minutes: options.minutes,
    translate: !!options.translateTo,
  });
}

/** Tutup fase unggah lalu mulai antrean proses. `patch` = isian form terbaru (untuk rekaman). */
export async function finalizeUpload(meetingId: string, convertDetail?: string, patch?: MeetingInput) {
  await requireSession();
  const audio = await uploadedAudio(meetingId);
  if (!audio?.n) throw new Error("Belum ada audio yang terunggah");
  const meeting = await db.query.meetings.findFirst({ where: eq(meetings.id, meetingId), columns: { status: true, options: true } });
  if (!meeting) throw new Error("Rapat tidak ditemukan");
  if (meeting.status !== "uploading") return; // sudah difinalisasi (klik ganda / tab lain)

  const values: Partial<typeof meetings.$inferInsert> = patchValues(patch);
  // Langkah dijadwalkan dulu, status "processing" paling akhir → pipeline tidak pernah
  // melihat rapat yang sedang diproses tanpa daftar langkah.
  await queueSteps(meetingId, values.options ?? meeting.options, convertDetail ?? `${audio.n} potongan`);
  await db
    .update(meetings)
    .set({ ...values, status: "processing", durationSec: audio.dur, error: null })
    .where(and(eq(meetings.id, meetingId), eq(meetings.status, "uploading")));
  await tryStartProcessing(meetingId);
  revalidatePath("/", "layout");
}
