// Logika murni untuk menyiapkan teks ke LLM (tanpa I/O, mudah diuji).
import { textCost } from "./text-cost.ts";
import { fmtTime } from "./transcript.ts";

export type SegLike = {
  id: number;
  startSec: number;
  text: string;
  flag: "ok" | "unclear" | "inaudible";
  speakerLabel: string | null;
};

export { textCost };

/** Kelompokkan baris menjadi batch ≤ maxChars (menjaga input LLM di bawah batas token/menit Groq). */
export function batchLines(lines: string[], maxChars: number): string[][] {
  const batches: string[][] = [];
  let cur: string[] = [];
  let n = 0;
  for (const line of lines) {
    const cost = textCost(line) + 1;
    if (cur.length && n + cost > maxChars) {
      batches.push(cur);
      cur = [];
      n = 0;
    }
    cur.push(line);
    n += cost;
  }
  if (cur.length) batches.push(cur);
  return batches;
}

/** Nama tampilan pembicara: nama dari daftar peserta, atau label "P1" bila belum diketahui. */
function speakerName(label: string | null, names: Record<string, string>) {
  if (!label) return null;
  return names[label] || label;
}

/** "[00:01:02] Budi: teks [kurang jelas]" — format yang dipakai untuk merapikan, notulen, & ekspor. */
export function transcriptLines(segs: SegLike[], names: Record<string, string> = {}) {
  return segs.map((s) => {
    const ts = `[${fmtTime(s.startSec)}]`;
    if (s.flag === "inaudible") return `${ts} [tidak terdengar]`;
    const who = speakerName(s.speakerLabel, names);
    return `${ts} ${who ? `${who}: ` : ""}${s.text}${s.flag === "unclear" ? " [kurang jelas]" : ""}`;
  });
}

export const paragraphs = (text: string) => text.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);

/** Konteks lebih pendek dari ini dikirim utuh; meringkasnya tidak menghemat berarti. */
export const BRIEF_MIN_CHARS = 1000;

/** Nama, singkatan, angka/kode, dan aksara CJK: hal yang tidak boleh hilang saat konteks diringkas. */
export function keyTerms(text: string): string[] {
  const found = text.match(
    /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]+|(?<=\b(?:pak|bu|bapak|ibu|mas|mbak|mr|mrs|ms)\.? )\p{L}+|[\p{L}\p{N}][\p{L}\p{N}.&/@_:%-]*/giu,
  );
  const honorific = new Set(
    [...text.matchAll(/\b(?:pak|bu|bapak|ibu|mas|mbak|mr|mrs|ms)\.? (\p{L}+)/giu)].map((m) => m[1]),
  );
  const terms = (found ?? [])
    .map((t) => t.replace(/[.:/&%-]+$/, (end) => (end.startsWith("%") ? "%" : "")))
    .filter((t) => t && (honorific.has(t) || /[\p{Lu}\p{N}\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/u.test(t)));
  return [...new Set(terms)];
}

/**
 * Terima ringkasan konteks hanya bila aman: setiap nama/istilah/angka yang hilang ditambahkan
 * kembali. null = pakai konteks asli (istilah tak bisa diperiksa, atau tidak cukup hemat).
 */
export function safeBrief(original: string, summary: string): string | null {
  // Ditulis tanpa huruf besar sama sekali → nama tidak bisa dikenali, jangan ambil risiko.
  if (!/\p{Lu}\p{Ll}/u.test(original)) return null;
  const have = summary.toLowerCase();
  const kept = new Set(keyTerms(summary).map((t) => t.toLowerCase()));
  const missing = keyTerms(original).filter((t) => {
    const low = t.toLowerCase();
    return !kept.has(low) && !(/[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/.test(t) && have.includes(low));
  });
  // Padanan ("良率 = yield") disalin utuh; istilahnya saja tanpa pasangan tidak berguna.
  const pairs = original
    .split(/[\n;]|\.\s/)
    .map((l) => l.trim())
    .filter((l) => /[=→]/.test(l) && !summary.includes(l));
  const brief = `${summary.trim()}${pairs.length ? `\n${pairs.join("\n")}` : ""}${missing.length ? `\nNama/istilah lain: ${missing.join(", ")}` : ""}`;
  return summary.trim() && brief.length <= original.length * 0.7 ? brief : null;
}

/** Panjang catatan per bagian agar gabungan seluruh catatan tetap muat untuk satu panggilan akhir. */
export const notesWordBudget = (parts: number) => Math.max(60, Math.min(200, Math.floor(1300 / Math.max(1, parts))));
