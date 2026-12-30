/**
 * Model teks Groq. Kuota tier gratis dihitung per model (~200K token/hari masing-masing),
 * jadi pekerjaan dibagi: "main" untuk hasil yang dibaca (terjemahan, notulen akhir, teks rapi),
 * "light" untuk tugas ringan (label pembicara, catatan awal notulen). Bila kuota HARIAN sebuah
 * model habis, otomatis pindah ke model cadangan.
 */
const MODELS = {
  main: "openai/gpt-oss-120b",
  light: "openai/gpt-oss-20b",
  backup: "qwen/qwen3.8-27b",
} as const;
export type Tier = "main" | "light";
export const CHAIN: Record<Tier, string[]> = {
  main: [MODELS.main, MODELS.backup],
  light: [MODELS.light, MODELS.backup],
};
export const isBackupModel = (model: string) => model === MODELS.backup;
