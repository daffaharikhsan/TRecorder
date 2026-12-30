import type { Range } from "../../../shared/lib/range.ts";
import { hasCjk } from "../text/cjk.ts";
import { findInaudible } from "./find-inaudible.ts";
import { flagFor } from "./segment-flag.ts";
import type { WhisperSegment } from "./whisper-segment.ts";

const MAX_DOUBTFUL = 0.05;
const MAX_MISSED = 0.03;

const rangesLength = (ranges: Range[]) => ranges.reduce((n, [a, b]) => n + b - a, 0);
const segmentsLength = (segs: WhisperSegment[]) => segs.reduce((n, s) => n + Math.max(0, s.end - s.start), 0);
/** Tanpa skor keyakinan, mutunya tidak bisa dinilai → anggap ragu. */
const isDoubtful = (s: WhisperSegment) => flagFor(s) !== "ok" || (s.avg_logprob ?? -1) < -0.5;

/** Porsi ucapan (menurut peta suara) yang tidak tertranskrip. */
function missedRatio(spoken: WhisperSegment[], speech: Range[]) {
  const total = rangesLength(speech);
  if (!total) return 0;
  return rangesLength(findInaudible(speech, spoken.map((s) => [s.start, s.end]))) / total;
}
/**
 * Bolehkah hasil Whisper turbo dipakai menggantikan large-v3? Turbo sedikit kurang akurat
 * (Groq: salah kata ±12% vs ±10%), jadi hanya diterima bila hampir seluruh ucapan
 * ditranskrip dengan yakin. Mandarin/Jepang/Korea selalu dikembalikan ke large-v3.
 */
export function turboAcceptable(segs: WhisperSegment[], speech: Range[]): boolean {
  const spoken = segs.filter((s) => s.text.trim());
  const total = segmentsLength(spoken);
  if (!total) return false;
  if (spoken.some((s) => hasCjk(s.text))) return false;
  if (segmentsLength(spoken.filter(isDoubtful)) / total > MAX_DOUBTFUL) return false;
  return missedRatio(spoken, speech) <= MAX_MISSED;
}
