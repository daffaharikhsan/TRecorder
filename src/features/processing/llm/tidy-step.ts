import "server-only";
import { runTextPart } from "@/features/processing/llm/run-text-part";
import { saveDocument } from "@/features/processing/llm/save-document";
import type { StepHandler } from "@/features/processing/llm/step-outcome";
import { batchBudget } from "@/features/processing/prompts/batch-budget";
import { tidyText } from "@/features/processing/prompts/tidy-text";
import { batchLines } from "@/features/processing/text/batch-lines";
import { transcriptLines } from "@/features/processing/text/transcript-lines";

export const tidyStep: StepHandler = (c, s) =>
  runTextPart(s, {
    batches: batchLines(transcriptLines(c.segs, c.names), batchBudget("tidy", c.llm)),
    run: (lines, part) => tidyText(c.llm, lines, part),
    save: (text) => saveDocument(c.meeting.id, "tidy", null, text),
    doneDetail: "Selesai",
  });
