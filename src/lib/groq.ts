import "server-only";
import Groq, { toFile } from "groq-sdk";
import type { WhisperSegment } from "./transcript";

export const WHISPER_MODELS = ["whisper-large-v3", "whisper-large-v3-turbo"] as const;
export const [WHISPER_BEST, WHISPER_TURBO] = WHISPER_MODELS;

let client: Groq | undefined;
function groq() {
  if (!process.env.GROQ_API_KEY) throw new Error("GROQ_API_KEY belum diisi");
  // Tanpa retry SDK: saat 429 SDK tidur selama `retry-after` (bisa >30 menit) di dalam fungsi, sehingga
  // fungsi mati kena batas durasi. Menunggu kuota dan mengulang gangguan dilakukan workflow.
  return (client ??= new Groq({ apiKey: process.env.GROQ_API_KEY, maxRetries: 0, timeout: 120_000 }));
}

/** Kuota Groq habis → workflow tidur `waitSec` lalu mencoba lagi. */
export class RateLimited extends Error {
  /** `fullWaitSec` = perkiraan Groq sebelum dibatasi 10 menit per tidur. */
  constructor(public waitSec: number, public fullWaitSec = waitSec) {
    super(`Kuota Groq habis, coba lagi dalam ${waitSec} detik`);
  }
}

/**
 * Model teks Groq. Kuota tier gratis dihitung per model (~200K token/hari masing-masing),
 * jadi pekerjaan dibagi: "main" untuk hasil yang dibaca (terjemahan, notulen akhir, teks rapi),
 * "light" untuk tugas ringan (label pembicara, catatan awal notulen). Bila kuota HARIAN sebuah
 * model habis, otomatis pindah ke model cadangan.
 */
export const MODELS = {
  main: "openai/gpt-oss-120b",
  light: "openai/gpt-oss-20b",
  backup: "qwen/qwen3.8-27b",
} as const;
type Tier = "main" | "light";
const CHAIN: Record<Tier, string[]> = {
  main: [MODELS.main, MODELS.backup],
  light: [MODELS.light, MODELS.backup],
};
export const isBackupModel = (model: string) => model === MODELS.backup;

/** Model yang kuota hariannya habis → dilewati sampai waktu ini (per instance server). */
const exhaustedUntil = new Map<string, number>();

function rateLimitInfo(e: unknown) {
  if (!(e instanceof Groq.APIError && e.status === 429)) return null;
  const retryAfter = Number(e.headers?.get?.("retry-after"));
  const waitSec = Math.ceil(retryAfter > 0 ? retryAfter : 30);
  // Pesan Groq menyebut jenis batasnya, mis. "... on tokens per day (TPD) ...".
  const daily = /per day|\(TPD\)|\(RPD\)/i.test(e.message) || waitSec > 300;
  return { waitSec, daily };
}

function rethrowRateLimit(e: unknown): never {
  const r = rateLimitInfo(e);
  if (r) throw new RateLimited(Math.min(600, r.waitSec), r.waitSec);
  throw e;
}

type ChatOpts = { system: string; user: string; maxTokens?: number; tier?: Tier };
type JsonSpec = { name: string; schema: Record<string, unknown> };
type Out<T> = { value: T; model: string };

async function callModel(model: string, { system, user, maxTokens = 4000 }: ChatOpts, json?: JsonSpec) {
  const gptOss = model.startsWith("openai/gpt-oss");
  // Selain gpt-oss: mode JSON biasa + skema ditulis di prompt (hasilnya tetap divalidasi pemanggil).
  const sys = json && !gptOss ? `${system}\n\nBalas HANYA dengan JSON valid sesuai skema berikut:\n${JSON.stringify(json.schema)}` : system;
  const res = await groq().chat.completions.create({
    model,
    messages: [
      { role: "system", content: sys },
      { role: "user", content: user },
    ],
    temperature: 0.2,
    max_completion_tokens: maxTokens,
    reasoning_effort: "low",
    // gpt-oss: buang penalaran dari respons; Qwen: sembunyikan blok <think>.
    ...(gptOss ? { include_reasoning: false } : { reasoning_format: "hidden" as const }),
    ...(json && {
      response_format: gptOss
        ? { type: "json_schema" as const, json_schema: { name: json.name, schema: json.schema, strict: true } }
        : { type: "json_object" as const },
    }),
  });
  const choice = res.choices[0];
  const text = (choice?.message?.content ?? "").replace(/<think>[\s\S]*?<\/think>/g, "").trim();
  if (!text) throw new Error("Respons model kosong");
  if (choice.finish_reason === "length") throw new Error("Respons model terpotong (bagian terlalu panjang)");
  return text;
}

/**
 * Satu panggilan LLM menurut tier. Batas per MENIT → tunggu (tetap pakai model terbaik);
 * batas per HARI → coba model berikutnya di rantai. Semua habis → RateLimited.
 */
async function chat(opts: ChatOpts, json?: JsonSpec): Promise<Out<string>> {
  let soonest = Infinity;
  for (const model of CHAIN[opts.tier ?? "main"]) {
    const until = exhaustedUntil.get(model) ?? 0;
    if (until > Date.now()) {
      soonest = Math.min(soonest, until);
      continue;
    }
    try {
      return { value: await callModel(model, opts, json), model };
    } catch (e) {
      const r = rateLimitInfo(e);
      if (!r) throw e;
      if (!r.daily) throw new RateLimited(Math.min(600, r.waitSec));
      exhaustedUntil.set(model, Date.now() + r.waitSec * 1000);
      soonest = Math.min(soonest, Date.now() + r.waitSec * 1000);
    }
  }
  throw new RateLimited(Math.min(600, Math.max(30, Math.ceil((soonest - Date.now()) / 1000))));
}

export const chatText = (opts: ChatOpts) => chat(opts);

export async function chatJson<T>(opts: ChatOpts, name: string, schema: Record<string, unknown>): Promise<Out<T>> {
  const out = await chat(opts, { name, schema });
  // Model non-strict kadang membungkus JSON dengan ```json … ```.
  const raw = out.value.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  return { value: JSON.parse(raw) as T, model: out.model };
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
