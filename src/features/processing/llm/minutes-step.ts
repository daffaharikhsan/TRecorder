import "server-only";
import { saveMinutes } from "@/features/processing/llm/save-minutes";
import { sourceLines } from "@/features/processing/llm/step-context";
import { backupTag, nothingToDo, partLabel, withBackup, type StepHandler } from "@/features/processing/llm/step-outcome";
import { batchBudget } from "@/features/processing/prompts/batch-budget";
import { finalMinutes } from "@/features/processing/prompts/final-minutes";
import { minutesNotes } from "@/features/processing/prompts/minutes-notes";
import { batchLines } from "@/features/processing/text/batch-lines";

const joinNotes = (parts: string[]) => parts.map((p, k) => `--- Bagian ${k + 1} ---\n${p}`).join("\n\n");

/** Rapat panjang: catatan per bagian dulu (map), lalu satu notulen akhir (reduce). */
export const minutesStep: StepHandler = async (c, s) => {
  const lang = c.meeting.options.minutesLang || "Indonesia";
  const batches = batchLines(sourceLines(c), batchBudget("minutes", c.llm));
  const n = batches.length;
  const i = s?.i ?? 0;
  const parts = [...(s?.parts ?? [])];
  if (!n) return nothingToDo("Tidak ada isi");

  if (n > 1 && i < n) {
    const r = await minutesNotes(c.llm, lang, batches[i], { i, n });
    parts[i] = r.value;
    const state = { i: i + 1, n, parts, backup: withBackup(s, r.model) };
    return { state, finished: false, detail: i + 1 < n ? partLabel(i + 1, n) : "Menyusun notulen" };
  }

  const material = n > 1 ? joinNotes(parts) : batches[0].join("\n");
  const { value, model } = await finalMinutes(c.llm, lang, material, c.roster, n > 1);
  await saveMinutes(c.meeting, value, model);
  const backup = withBackup(s, model);
  return {
    state: { i: n + 1, n, parts, backup },
    finished: true,
    detail: `${value.action_items.length} action item${backupTag(backup)}`,
  };
};
