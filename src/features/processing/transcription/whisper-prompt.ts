import { textCost } from "../text/text-cost.ts";

/** Prompt Whisper: istilah + ujung teks potongan sebelumnya (batas Whisper ±224 token). */
export function buildWhisperPrompt(terms: string[], prevText: string | null) {
  const glossary = terms.filter(Boolean).join(", ").slice(0, 400);
  // Ambil ujung teks sebelumnya sampai "bobot" ±400 (aksara Mandarin dihitung 3×, jauh lebih padat token).
  let tail = (prevText ?? "").slice(-400);
  while (tail && textCost(tail) > 400) tail = tail.slice(Math.ceil(tail.length / 10));
  return [glossary, tail].filter(Boolean).join(". ") || undefined;
}
