import type { MeetingOptions, StepState } from "@/db/schema";
import type { ExportData, ExportMinutes } from "@/features/exports/types";
import type { LlmStep } from "@/features/processing/steps/llm-steps";

export type MeetingInput = {
  title: string;
  context: string;
  glossary: string[];
  language: string; // "" = otomatis
  whisperModel: string;
  options: Omit<MeetingOptions, "autoTitle">;
};

export type ReprocessInput = {
  steps: Record<LlmStep, boolean>;
  context: string;
  glossary: string[];
  minutesLang: string;
  translateTo: string;
};

export type MeetingViewData = Omit<ExportData, "segments" | "minutes"> & {
  id: string;
  status: "uploading" | "processing" | "done" | "error";
  error: string | null;
  whisperModel: string;
  rawText: string | null;
  context: string | null;
  glossary: string | null;
  options: MeetingOptions;
  chunks: { idx: number; status: string; rawText: string | null; error: string | null }[];
  steps: { step: string; status: string; detail: string | null; state: StepState | null }[];
  segments: (ExportData["segments"][number] & { id: number })[];
  minutes: (Omit<ExportMinutes, "actionItems"> & { actionItems: (ExportMinutes["actionItems"][number] & { id: number })[] }) | null;
};
