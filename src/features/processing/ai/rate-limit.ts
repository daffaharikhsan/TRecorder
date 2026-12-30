import "server-only";
import Groq from "groq-sdk";

/** Kuota Groq habis → workflow tidur `waitSec` lalu mencoba lagi. */
export class RateLimited extends Error {
  /** `fullWaitSec` = perkiraan Groq sebelum dibatasi 10 menit per tidur. */
  constructor(public waitSec: number, public fullWaitSec = waitSec) {
    super(`Kuota Groq habis, coba lagi dalam ${waitSec} detik`);
  }
}

/** Workflow tidur paling lama 10 menit sekali, lalu mengecek kuota lagi. */
export const MAX_WAIT_SEC = 600;

/** null = `e` bukan soal kuota. */
export function rateLimitInfo(e: unknown) {
  if (!(e instanceof Groq.APIError && e.status === 429)) return null;
  const retryAfter = Number(e.headers?.get?.("retry-after"));
  const waitSec = Math.ceil(retryAfter > 0 ? retryAfter : 30);
  // Pesan Groq menyebut jenis batasnya, mis. "... on tokens per day (TPD) ...".
  const daily = /per day|\(TPD\)|\(RPD\)/i.test(e.message) || waitSec > 300;
  return { waitSec, daily };
}
