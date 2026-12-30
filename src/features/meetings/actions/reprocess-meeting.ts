"use server";

import { eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { meetings, segments, type MeetingOptions } from "@/db/schema";
import { requireSession } from "@/features/auth/server/require-session";
import { clearResults } from "@/features/meetings/server/clear-results";
import { cleanContext, cleanGlossary, cleanMinutesLang, cleanTranslateTo } from "@/features/meetings/server/meeting-input";
import type { ReprocessInput } from "@/features/meetings/types";
import { queueLlmSteps } from "@/features/processing/steps/queue-llm-steps";
import { tryStartProcessing } from "@/features/processing/workflow/start-processing";

async function hasTranscript(meetingId: string) {
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(segments).where(eq(segments.meetingId, meetingId));
  return n > 0;
}

function mergeOptions(current: MeetingOptions, steps: ReprocessInput["steps"], input: ReprocessInput): MeetingOptions {
  return {
    ...current,
    ...(steps.speakers && { speakers: true }),
    ...(steps.tidy && { tidy: true }),
    ...(steps.minutes && { minutes: true }),
    minutesLang: cleanMinutesLang(input.minutesLang),
    translateTo: steps.translate ? cleanTranslateTo(input.translateTo) : current.translateTo,
  };
}

/** Jalankan ulang langkah LLM yang dipilih memakai transkrip yang sudah ada (audio sudah dihapus). */
export async function reprocessMeeting(meetingId: string, input: ReprocessInput) {
  await requireSession();
  const meeting = await db.query.meetings.findFirst({ where: eq(meetings.id, meetingId) });
  if (!meeting) throw new Error("Rapat tidak ditemukan");
  if (meeting.status === "processing" || meeting.status === "uploading") throw new Error("Rapat masih diproses");
  if (!(await hasTranscript(meetingId))) throw new Error("Belum ada transkrip untuk diproses ulang");

  const steps = { ...input.steps, translate: input.steps.translate && !!input.translateTo };
  const queue = queueLlmSteps(meetingId, steps);
  if (!queue) throw new Error("Pilih minimal satu hasil");

  const restart = db
    .update(meetings)
    .set({
      status: "processing",
      error: null,
      options: mergeOptions(meeting.options, steps, input),
      context: cleanContext(input.context),
      glossary: cleanGlossary(input.glossary),
    })
    .where(eq(meetings.id, meetingId));
  // Langkah dijadwalkan dalam batch yang sama (atomik) agar pipeline yang
  // kebetulan berjalan tidak melihat rapat "processing" tanpa langkah lalu menandainya selesai.
  await db.batch([queue, ...clearResults(meetingId, steps), restart]);
  await tryStartProcessing(meetingId);
  revalidatePath("/", "layout");
}
