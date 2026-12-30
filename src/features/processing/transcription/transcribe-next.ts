import "server-only";
import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { audioChunks, meetings } from "@/db/schema";
import { RateLimited } from "@/features/processing/ai/rate-limit";
import { MAX_ATTEMPTS } from "@/features/processing/pipeline/limits";
import { waitDetail, type StepResult } from "@/features/processing/pipeline/step-result";
import { setStep } from "@/features/processing/steps/set-step";
import { claimNextChunk, type ClaimedChunk } from "@/features/processing/transcription/claim-chunk";
import { saveChunk } from "@/features/processing/transcription/save-chunk";
import { chunkNo, transcribeChunk, type ChunkText } from "@/features/processing/transcription/transcribe-chunk";
import { errMsg } from "@/shared/lib/error-message";

const updateChunk = (id: number, values: Pick<typeof audioChunks.$inferInsert, "status" | "error">) =>
  db.update(audioChunks).set(values).where(eq(audioChunks.id, id));

/** Transkripsi tidak bisa dilanjutkan: hentikan rapat dengan pesan ini. */
async function failMeeting(meetingId: string, error: string): Promise<StepResult> {
  await setStep(meetingId, "transcribe", "error", error);
  await db.update(meetings).set({ status: "error", error }).where(eq(meetings.id, meetingId));
  return { state: "error", error };
}

/** Kuota habis: kembalikan potongan ke antrean tanpa dihitung sebagai percobaan. */
async function releaseForQuota(meetingId: string, chunk: ClaimedChunk, waitSec: number): Promise<StepResult> {
  await db
    .update(audioChunks)
    .set({ status: "uploaded", attempts: sql`${audioChunks.attempts} - 1` })
    .where(eq(audioChunks.id, chunk.id));
  await setStep(meetingId, "transcribe", "running", waitDetail(waitSec));
  return { state: "wait", waitSec };
}

async function recordFailure(meetingId: string, chunk: ClaimedChunk, no: number, msg: string): Promise<StepResult> {
  await updateChunk(chunk.id, { status: "error", error: msg });
  if (chunk.attempts < MAX_ATTEMPTS) return { state: "working", warning: msg };
  return failMeeting(meetingId, `Potongan ${no} gagal ditranskrip: ${msg}`);
}

export async function transcribeNext(meeting: typeof meetings.$inferSelect, chunks: ChunkText[]): Promise<StepResult> {
  const chunk = await claimNextChunk(meeting.id);
  if (!chunk) return { state: "busy" };
  const no = chunkNo(chunks, chunk.idx);

  // Percobaan sebelumnya mati tanpa sempat mencatat gagal (mis. fungsi kena batas waktu) → hentikan.
  if (chunk.attempts > MAX_ATTEMPTS) {
    const error = `Potongan ${no} gagal ditranskrip berulang kali (waktu habis)`;
    await updateChunk(chunk.id, { status: "error", error });
    return failMeeting(meeting.id, error);
  }

  await setStep(meeting.id, "transcribe", "running", `Potongan ${no}/${chunks.length}`);
  try {
    await saveChunk(meeting.id, chunk, await transcribeChunk(meeting, chunks, chunk));
    return { state: "working" };
  } catch (e) {
    if (e instanceof RateLimited) return releaseForQuota(meeting.id, chunk, e.waitSec);
    return recordFailure(meeting.id, chunk, no, errMsg(e));
  }
}
