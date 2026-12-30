import "server-only";
import { runTextPart } from "@/features/processing/llm/run-text-part";
import { saveDocument } from "@/features/processing/llm/save-document";
import { sourceLines } from "@/features/processing/llm/step-context";
import { nothingToDo, type StepHandler } from "@/features/processing/llm/step-outcome";
import { batchBudget } from "@/features/processing/prompts/batch-budget";
import { translateText } from "@/features/processing/prompts/translate-text";
import { batchLines } from "@/features/processing/text/batch-lines";

export const translateStep: StepHandler = async (c, s) => {
  const lang = c.meeting.options.translateTo;
  if (!lang) return nothingToDo("Tidak dipilih");
  return runTextPart(s, {
    batches: batchLines(sourceLines(c), batchBudget("translate", c.llm)),
    run: (lines) => translateText(c.llm, lang, lines, !c.tidy),
    save: (text) => saveDocument(c.meeting.id, "translation", lang, text),
    doneDetail: lang,
  });
};
