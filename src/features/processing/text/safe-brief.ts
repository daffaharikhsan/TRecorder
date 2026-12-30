// Penjaga mutu ringkasan konteks rapat (murni).
import { hasCjk } from "./cjk.ts";
import { keyTerms } from "./key-terms.ts";

/** Konteks lebih pendek dari ini dikirim utuh; meringkasnya tidak menghemat berarti. */
export const BRIEF_MIN_CHARS = 1000;

/** Nama/istilah/angka di teks asli yang hilang dari ringkasan. */
function missingTerms(original: string, summary: string) {
  const have = summary.toLowerCase();
  const kept = new Set(keyTerms(summary).map((t) => t.toLowerCase()));
  return keyTerms(original).filter((t) => {
    const low = t.toLowerCase();
    if (kept.has(low)) return false;
    return !(hasCjk(t) && have.includes(low));
  });
}

/** Padanan ("良率 = yield") disalin utuh; istilahnya saja tanpa pasangan tidak berguna. */
function missingPairs(original: string, summary: string) {
  return original
    .split(/[\n;]|\.\s/)
    .map((l) => l.trim())
    .filter((l) => /[=→]/.test(l) && !summary.includes(l));
}

/**
 * Terima ringkasan konteks hanya bila aman: setiap nama/istilah/angka yang hilang ditambahkan
 * kembali. null = pakai konteks asli (istilah tak bisa diperiksa, atau tidak cukup hemat).
 */
export function safeBrief(original: string, summary: string): string | null {
  // Ditulis tanpa huruf besar sama sekali → nama tidak bisa dikenali, jangan ambil risiko.
  if (!/\p{Lu}\p{Ll}/u.test(original)) return null;
  if (!summary.trim()) return null;
  const pairs = missingPairs(original, summary);
  const terms = missingTerms(original, summary);
  const brief = [summary.trim(), ...pairs, ...(terms.length ? [`Nama/istilah lain: ${terms.join(", ")}`] : [])].join("\n");
  return brief.length <= original.length * 0.7 ? brief : null;
}
