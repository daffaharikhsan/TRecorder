import { WHISPER_BEST, WHISPER_TURBO } from "@/features/processing/ai/whisper-models";

export type WhisperChoice = {
  label: string;
  desc: string;
  model: string;
  /** Jangan pernah dibantu model cepat. */
  bestOnly: boolean;
};

export const WHISPER_CHOICES: WhisperChoice[] = [
  { label: "Cepat", desc: "Model cepat, sedikit kurang akurat", model: WHISPER_TURBO, bestOnly: false },
  {
    label: "Akurat",
    desc: "Model terbaik; dibantu model cepat bila kuota habis dan hasilnya meyakinkan",
    model: WHISPER_BEST,
    bestOnly: false,
  },
  { label: "Lebih akurat", desc: "Selalu model terbaik; menunggu lebih lama bila kuota habis", model: WHISPER_BEST, bestOnly: true },
];
export const DEFAULT_WHISPER = WHISPER_CHOICES[1];
