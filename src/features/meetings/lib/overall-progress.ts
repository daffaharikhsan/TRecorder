import type { MeetingViewData } from "@/features/meetings/types";

type Step = MeetingViewData["steps"][number];

/** Transkripsi paling lama, hapus audio nyaris seketika. */
const WEIGHTS: Record<string, number> = { transcribe: 3, cleanup: 0.2 };

function transcribeFraction(chunks: MeetingViewData["chunks"]) {
  if (!chunks.length) return 0;
  return chunks.filter((c) => c.status === "done").length / chunks.length;
}

/** Kemajuan satu langkah (0–1). */
function stepFraction(s: Step, chunks: MeetingViewData["chunks"]) {
  if (s.status === "done" || s.status === "error") return 1;
  if (s.step === "transcribe") return transcribeFraction(chunks);
  if (!s.state?.n) return 0;
  // Notulen rapat panjang punya satu putaran akhir setelah catatan per bagian.
  const extra = s.step === "minutes" && s.state.n > 1 ? 1 : 0;
  return Math.min(0.95, s.state.i / (s.state.n + extra));
}

/** Progres gabungan semua langkah aktif; transkripsi diberi bobot lebih besar. */
export function overallProgress({ steps, chunks }: Pick<MeetingViewData, "steps" | "chunks">) {
  let sum = 0;
  let weight = 0;
  for (const s of steps) {
    if (s.status === "skipped") continue;
    const w = WEIGHTS[s.step] ?? 1;
    sum += stepFraction(s, chunks) * w;
    weight += w;
  }
  return weight ? sum / weight : 0;
}
