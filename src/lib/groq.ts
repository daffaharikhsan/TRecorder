import "server-only";
import Groq, { toFile } from "groq-sdk";
import type { WhisperSegment } from "./transcript";

export const WHISPER_MODELS = ["whisper-large-v3", "whisper-large-v3-turbo"] as const;
export type WhisperModel = (typeof WHISPER_MODELS)[number];

let client: Groq | undefined;
function groq() {
  if (!process.env.GROQ_API_KEY) throw new Error("GROQ_API_KEY belum diisi");
  // Retry minimal: menunggu kuota dilakukan di browser agar fungsi tidak melewati batas durasi.
  return (client ??= new Groq({ apiKey: process.env.GROQ_API_KEY, maxRetries: 1, timeout: 120_000 }));
}

/** Kuota Groq habis — browser menunggu `waitSec` lalu mencoba lagi. */
export class RateLimited extends Error {
  constructor(public waitSec: number) {
    super(`Kuota Groq habis, coba lagi dalam ${waitSec} detik`);
  }
}

export async function transcribeAudio(
  audio: Buffer,
  opts: { model: string; language: string | null; prompt?: string },
): Promise<{ text: string; segments: WhisperSegment[] }> {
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
    if (e instanceof Groq.APIError && e.status === 429) {
      const retryAfter = Number(e.headers?.get?.("retry-after"));
      throw new RateLimited(Math.min(600, Math.ceil(retryAfter > 0 ? retryAfter : 30)));
    }
    throw e;
  }
}
