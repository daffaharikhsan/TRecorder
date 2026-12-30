import { contextBlock, type MeetingContext } from "@/features/processing/prompts/meeting-context";
import { textCost } from "@/features/processing/text/text-cost";

/** Batas karakter input per panggilan (±4 karakter/token; batas Groq gratis 8K token/menit termasuk output). */
const BATCH_CHARS = { speakers: 5000, tidy: 6000, minutes: 7000, translate: 5000 } as const;

/** Ruang untuk teks transkrip per panggilan, dikurangi ukuran konteks & daftar istilah yang ikut dikirim. */
export function batchBudget(step: keyof typeof BATCH_CHARS, ctx: MeetingContext) {
  return Math.max(1500, BATCH_CHARS[step] - textCost(contextBlock(ctx, step === "speakers")));
}
