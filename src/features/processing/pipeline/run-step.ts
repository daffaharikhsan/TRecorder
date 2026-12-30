import "server-only";
import { and, asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { audioChunks, meetings, processingSteps } from "@/db/schema";
import { finishMeeting } from "@/features/processing/pipeline/finish-meeting";
import type { StepResult } from "@/features/processing/pipeline/step-result";
import { runLlmStep } from "@/features/processing/llm/run-llm-step";
import { finalizeTranscript } from "@/features/processing/transcription/finalize-transcript";
import { transcribeNext } from "@/features/processing/transcription/transcribe-next";

const loadChunks = (meetingId: string) =>
  db
    .select({ idx: audioChunks.idx, status: audioChunks.status, rawText: audioChunks.rawText })
    .from(audioChunks)
    .where(eq(audioChunks.meetingId, meetingId))
    .orderBy(asc(audioChunks.idx));

const loadTranscribeStep = (meetingId: string) =>
  db.query.processingSteps.findFirst({
    where: and(eq(processingSteps.meetingId, meetingId), eq(processingSteps.step, "transcribe")),
  });

/**
 * Pipeline digerakkan workflow di server (workflow/process-meeting.ts): setiap panggilan mengerjakan
 * SATU unit kerja (satu potongan audio / satu bagian teks untuk LLM) agar selalu di bawah batas
 * durasi fungsi Vercel dan batas token/menit Groq. Status tersimpan di database,
 * jadi bisa dilanjutkan kapan saja.
 */
export async function runStep(meetingId: string): Promise<StepResult> {
  const meeting = await db.query.meetings.findFirst({ where: eq(meetings.id, meetingId) });
  if (!meeting) return { state: "error", error: "Rapat tidak ditemukan" };
  if (meeting.status === "uploading") return { state: "uploading" };
  if (meeting.status === "done") return { state: "done" };
  if (meeting.status === "error") return { state: "error", error: meeting.error ?? "Gagal" };

  // 1) Transkripsi per potongan
  const chunks = await loadChunks(meetingId);
  if (chunks.some((c) => c.status !== "done")) return transcribeNext(meeting, chunks);

  // 2) Gabungkan teks asli + hapus audio (sekali saja)
  const transcribe = await loadTranscribeStep(meetingId);
  if (transcribe?.status !== "done") {
    await finalizeTranscript(meetingId, chunks, transcribe?.state?.turboUsed?.length ?? 0);
    return { state: "working" };
  }

  // 3) Langkah LLM, satu bagian per panggilan
  const llm = await runLlmStep(meeting);
  if (llm) return llm;

  // 4) Selesai
  await finishMeeting(meetingId);
  return { state: "done" };
}
