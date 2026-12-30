import type { WhisperSegment } from "./whisper-segment.ts";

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
