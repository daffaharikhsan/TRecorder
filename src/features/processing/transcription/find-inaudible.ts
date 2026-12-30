import type { Range } from "../../../shared/lib/range.ts";

/** Bagian dari rentang ucapan yang tidak tertutup `covered` (sudah urut). */
function uncovered([from, to]: Range, covered: Range[]): Range[] {
  const gaps: Range[] = [];
  let pos = from;
  for (const [start, end] of covered) {
    if (end <= pos || start >= to) continue;
    if (start > pos) gaps.push([pos, start]);
    pos = Math.max(pos, end);
    if (pos >= to) return gaps;
  }
  gaps.push([pos, to]);
  return gaps;
}

/**
 * [tidak terdengar]: bagian yang menurut peta suara ada ucapannya, tetapi tidak
 * tercakup segmen Whisper mana pun, sepanjang ≥ minGap detik.
 */
export function findInaudible(speech: Range[], covered: Range[], minGap = 2.5, pad = 0.4): Range[] {
  const padded = covered.map(([s, e]): Range => [s - pad, e + pad]).sort((a, b) => a[0] - b[0]);
  return speech.flatMap((range) => uncovered(range, padded)).filter(([s, e]) => e - s >= minGap);
}
