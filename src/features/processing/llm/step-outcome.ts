import type { StepState } from "@/db/schema";
import { isBackupModel } from "@/features/processing/ai/llm-models";
import type { StepContext } from "@/features/processing/llm/step-context";

export type Outcome = { state: StepState; finished: boolean; detail: string };
/** Mengerjakan satu bagian dari sebuah langkah LLM. */
export type StepHandler = (c: StepContext, s: StepState | null) => Promise<Outcome>;

/** Langkah selesai tanpa ada yang dikerjakan. */
export const nothingToDo = (detail: string): Outcome => ({ state: { i: 0, n: 0 }, finished: true, detail });
/** Tandai bila ada bagian yang dikerjakan model cadangan. */
export const withBackup = (s: StepState | null, model: string) => !!s?.backup || isBackupModel(model);
export const backupTag = (b: boolean) => (b ? " · model cadangan" : "");
export const partLabel = (i: number, n: number) => (n > 1 ? `Bagian ${Math.min(i + 1, n)}/${n}` : "");
