// Logika murni untuk penanda kualitas transkrip.
import type { Range } from "./audio/plan.ts";
import { textCost } from "./text-cost.ts";

export type WhisperSegment = {
  start: number;
  end: number;
  text: string;
  avg_logprob?: number;
  no_speech_prob?: number;
  compression_ratio?: number;
};

export type Flag = "ok" | "unclear" | "inaudible";

/**
 * [kurang jelas] bila Whisper ragu (logprob rendah), kemungkinan halusinasi
 * (teks berulang → compression ratio tinggi), atau kemungkinan besar bukan ucapan.
 * Ambang mengikuti heuristik bawaan Whisper.
 */
export function flagFor(s: WhisperSegment): Flag {
  if ((s.avg_logprob ?? 0) < -1) return "unclear";
  if ((s.compression_ratio ?? 0) > 2.4) return "unclear";
  if ((s.no_speech_prob ?? 0) > 0.6 && (s.avg_logprob ?? 0) < -0.5) return "unclear";
  return "ok";
}

const CJK = /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/;
export const hasCjk = (s: string | null | undefined) => CJK.test(s ?? "");

/**
 * Bolehkah hasil Whisper turbo dipakai menggantikan large-v3? Turbo sedikit kurang akurat
 * (Groq: salah kata ±12% vs ±10%), jadi hanya diterima bila hampir seluruh ucapan
 * ditranskrip dengan yakin. Mandarin/Jepang/Korea selalu dikembalikan ke large-v3.
 */
export function turboAcceptable(segs: WhisperSegment[], speech: Range[]): boolean {
  const spoken = segs.filter((s) => s.text.trim());
  const dur = (s: WhisperSegment) => Math.max(0, s.end - s.start);
  const total = spoken.reduce((n, s) => n + dur(s), 0);
  if (!total || spoken.some((s) => hasCjk(s.text))) return false;
  // Tanpa skor keyakinan, mutunya tidak bisa dinilai → anggap ragu.
  const doubtful = spoken.filter((s) => flagFor(s) !== "ok" || (s.avg_logprob ?? -1) < -0.5);
  if (doubtful.reduce((n, s) => n + dur(s), 0) / total > 0.05) return false;
  const speechTotal = speech.reduce((n, [a, b]) => n + b - a, 0);
  const missed = findInaudible(speech, spoken.map((s) => [s.start, s.end])).reduce((n, [a, b]) => n + b - a, 0);
  return !speechTotal || missed / speechTotal <= 0.03;
}

/**
 * [tidak terdengar]: bagian yang menurut peta suara ada ucapannya, tetapi tidak
 * tercakup segmen Whisper mana pun, sepanjang ≥ minGap detik.
 */
export function findInaudible(speech: Range[], covered: Range[], minGap = 2.5, pad = 0.4): Range[] {
  const cov = covered
    .map(([s, e]): Range => [s - pad, e + pad])
    .sort((a, b) => a[0] - b[0]);
  const out: Range[] = [];
  for (const [rs, re] of speech) {
    let pos = rs;
    for (const [cs, ce] of cov) {
      if (ce <= pos || cs >= re) continue;
      if (cs > pos) out.push([pos, cs]);
      pos = Math.max(pos, ce);
      if (pos >= re) break;
    }
    if (pos < re) out.push([pos, re]);
  }
  return out.filter(([s, e]) => e - s >= minGap);
}

/** Prompt Whisper: istilah + ujung teks potongan sebelumnya (batas Whisper ±224 token). */
export function buildWhisperPrompt(terms: string[], prevText: string | null) {
  const glossary = terms.filter(Boolean).join(", ").slice(0, 400);
  // Ambil ujung teks sebelumnya sampai "bobot" ±400 (aksara Mandarin dihitung 3×, jauh lebih padat token).
  let tail = (prevText ?? "").slice(-400);
  while (tail && textCost(tail) > 400) tail = tail.slice(Math.ceil(tail.length / 10));
  return [glossary, tail].filter(Boolean).join(". ") || undefined;
}

export function fmtTime(sec: number, withHours = true) {
  const s = Math.max(0, Math.floor(sec));
  const p = (n: number) => String(n).padStart(2, "0");
  const hms = `${p(Math.floor(s / 3600))}:${p(Math.floor((s % 3600) / 60))}:${p(s % 60)}`;
  return withHours ? hms : hms.slice(3);
}
