import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { meetings } from "@/db/schema";
import { setStep } from "@/features/processing/steps/set-step";
import { deleteMeetingAudio } from "@/features/processing/transcription/audio-storage";
import type { ChunkText } from "@/features/processing/transcription/transcribe-chunk";
import { errMsg } from "@/shared/lib/error-message";

/** Audio dihapus segera setelah transkrip selesai; gagal menghapus tidak menggagalkan rapat. */
async function cleanupAudio(meetingId: string) {
  await setStep(meetingId, "cleanup", "running");
  try {
    await deleteMeetingAudio(meetingId);
    await setStep(meetingId, "cleanup", "done");
  } catch (e) {
    await setStep(meetingId, "cleanup", "error", errMsg(e));
  }
}

export async function finalizeTranscript(meetingId: string, chunks: ChunkText[], turbo: number) {
  const rawText = chunks.map((c) => c.rawText?.trim()).filter(Boolean).join(" ");
  await db.update(meetings).set({ rawText }).where(eq(meetings.id, meetingId));
  await cleanupAudio(meetingId);
  await setStep(meetingId, "transcribe", "done", `${chunks.length} potongan${turbo ? ` · ${turbo} turbo` : ""}`);
}
