import "server-only";
import { toFile } from "groq-sdk";
import { groq } from "@/features/processing/ai/groq-client";
import { MAX_WAIT_SEC, RateLimited, rateLimitInfo } from "@/features/processing/ai/rate-limit";
import type { WhisperSegment } from "@/features/processing/transcription/whisper-segment";

export type TranscribeOpts = { model: string; language: string | null; prompt?: string };
export type Transcription = { text: string; segments: WhisperSegment[] };

function rethrowRateLimit(e: unknown): never {
  const limit = rateLimitInfo(e);
  if (!limit) throw e;
  throw new RateLimited(Math.min(MAX_WAIT_SEC, limit.waitSec), limit.waitSec);
}

export async function transcribeAudio(audio: Buffer, opts: TranscribeOpts): Promise<Transcription> {
  try {
    const res = await groq().audio.transcriptions.create({
      file: await toFile(audio, "chunk.ogg", { type: "audio/ogg" }),
      model: opts.model,
      response_format: "verbose_json",
      language: opts.language || undefined,
      prompt: opts.prompt,
      temperature: 0,
    });
    // verbose_json menambahkan `segments`, tapi tipe SDK hanya mendeklarasikan `text`.
    const r = res as typeof res & { segments?: WhisperSegment[] };
    return { text: r.text?.trim() ?? "", segments: r.segments ?? [] };
  } catch (e) {
    rethrowRateLimit(e);
  }
}
