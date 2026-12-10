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

/** Kuota Groq habis ??browser menunggu `waitSec` lalu mencoba lagi. */
export class RateLimited extends Error {
  constructor(public waitSec: number) {
    super(`Kuota Groq habis, coba lagi dalam ${waitSec} detik`);
  }
}

export const LLM_MODEL = "openai/gpt-oss-120b";

function rethrowRateLimit(e: unknown): never {
  if (e instanceof Groq.APIError && e.status === 429) {
    const retryAfter = Number(e.headers?.get?.("retry-after"));
    throw new RateLimited(Math.min(600, Math.ceil(retryAfter > 0 ? retryAfter : 30)));
  }
  throw e;
}

type ChatOpts = { system: string; user: string; maxTokens?: number };

/**
 * Satu panggilan gpt-oss-120b. Batas tier gratis 8K token/menit (input + output),
 * jadi pemanggil wajib menjaga input kecil (lihat batasan karakter di llm.ts).
 */
async function chat({ system, user, maxTokens = 4000 }: ChatOpts, json?: { name: string; schema: Record<string, unknown> }) {
  try {
    const res = await groq().chat.completions.create({
      model: LLM_MODEL,
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
      temperature: 0.2,
      max_completion_tokens: maxTokens,
      reasoning_effort: "low",
      include_reasoning: false,
      ...(json && {
        response_format: { type: "json_schema", json_schema: { name: json.name, schema: json.schema, strict: true } },
      }),
    });
    const choice = res.choices[0];
    const text = choice?.message?.content?.trim() ?? "";
    if (!text) throw new Error("Respons model kosong");
    if (choice.finish_reason === "length") throw new Error("Respons model terpotong (bagian terlalu panjang)");
    return text;
  } catch (e) {
    rethrowRateLimit(e);
  }
}

export const chatText = (opts: ChatOpts) => chat(opts);

export async function chatJson<T>(opts: ChatOpts, name: string, schema: Record<string, unknown>): Promise<T> {
  return JSON.parse(await chat(opts, { name, schema })) as T;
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
    rethrowRateLimit(e);
  }
}
