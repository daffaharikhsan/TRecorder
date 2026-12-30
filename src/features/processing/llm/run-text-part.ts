import "server-only";
import type { StepState } from "@/db/schema";
import { backupTag, partLabel, withBackup, type Outcome } from "@/features/processing/llm/step-outcome";
import type { Part } from "@/features/processing/prompts/part";

type Job = {
  batches: string[][];
  run: (lines: string[], part: Part) => Promise<{ value: string; model: string }>;
  /** Dipanggil dengan gabungan semua bagian setelah bagian terakhir selesai. */
  save: (text: string) => Promise<void>;
  doneDetail: string;
};

/** Kerjakan satu bagian dari langkah yang menghasilkan teks panjang (rapikan, terjemahan). */
export async function runTextPart(s: StepState | null, { batches, run, save, doneDetail }: Job): Promise<Outcome> {
  const n = batches.length;
  const i = s?.i ?? 0;
  const parts = [...(s?.parts ?? [])];
  let backup = !!s?.backup;
  if (n) {
    const r = await run(batches[i], { i, n });
    parts[i] = r.value;
    backup = withBackup(s, r.model);
  }
  const state = { i: i + 1, n, parts, backup };
  if (i + 1 < n) return { state, finished: false, detail: partLabel(i + 1, n) };
  await save(parts.join("\n\n"));
  return { state, finished: true, detail: `${doneDetail}${backupTag(backup)}` };
}
