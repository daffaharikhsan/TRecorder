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

/** Panjang catatan per bagian agar gabungan seluruh catatan tetap muat untuk satu panggilan akhir. */
export const notesWordBudget = (parts: number) => Math.max(60, Math.min(200, Math.floor(1300 / Math.max(1, parts))));
