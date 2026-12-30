import "server-only";
import { callModel, type ChatOpts, type JsonSpec } from "@/features/processing/ai/chat-model";
import { CHAIN } from "@/features/processing/ai/llm-models";
import { MAX_WAIT_SEC, RateLimited, rateLimitInfo } from "@/features/processing/ai/rate-limit";

type Out<T> = { value: T; model: string };
/** Model yang kuota hariannya habis → dilewati sampai waktu ini (per instance server). */
const exhaustedUntil = new Map<string, number>();

/** Kuota harian habis → tandai model dilewati. Batas per menit atau kesalahan lain → lempar. */
function markExhausted(model: string, e: unknown) {
  const limit = rateLimitInfo(e);
  if (!limit) throw e;
  if (!limit.daily) throw new RateLimited(Math.min(MAX_WAIT_SEC, limit.waitSec));
  exhaustedUntil.set(model, Date.now() + limit.waitSec * 1000);
}

/** Lama menunggu sampai model pertama di rantai pulih (dibatasi 30 detik – 10 menit). */
function soonestWaitSec(models: string[]) {
  const soonest = Math.min(...models.map((m) => exhaustedUntil.get(m) ?? Infinity));
  return Math.min(MAX_WAIT_SEC, Math.max(30, Math.ceil((soonest - Date.now()) / 1000)));
}

/**
 * Satu panggilan LLM menurut tier. Batas per MENIT → tunggu (tetap pakai model terbaik);
 * batas per HARI → coba model berikutnya di rantai. Semua habis → RateLimited.
 */
async function chat(opts: ChatOpts, json?: JsonSpec): Promise<Out<string>> {
  const models = CHAIN[opts.tier ?? "main"];
  for (const model of models) {
    if ((exhaustedUntil.get(model) ?? 0) > Date.now()) continue;
    try {
      return { value: await callModel(model, opts, json), model };
    } catch (e) {
      markExhausted(model, e);
    }
  }
  throw new RateLimited(soonestWaitSec(models));
}

export const chatText = (opts: ChatOpts) => chat(opts);

export async function chatJson<T>(opts: ChatOpts, name: string, schema: Record<string, unknown>): Promise<Out<T>> {
  const out = await chat(opts, { name, schema });
  // Model non-strict kadang membungkus JSON dengan ```json … ```.
  const raw = out.value.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  return { value: JSON.parse(raw) as T, model: out.model };
}
