import "server-only";
import type { MeetingOptions } from "@/db/schema";
import type { MeetingInput } from "@/features/meetings/types";
import { WHISPER_MODELS } from "@/features/processing/ai/whisper-models";
import { cleanText } from "@/shared/lib/clean-text";
import { fmtDateTime } from "@/shared/lib/format-date";

// Isian dari browser tidak dipercaya: dirapikan & dibatasi panjangnya sebelum disimpan.

export const cleanContext = (s: string) => cleanText(s, 4000) || null;
export const cleanGlossary = (terms: string[]) => cleanText(terms.map((t) => t.trim()).filter(Boolean).join(", "), 2000) || null;
export const cleanMinutesLang = (lang: string) => (lang === "English" ? "English" : "Indonesia");
export const cleanTitle = (s: string) => cleanText(s, 200);
export const cleanTranslateTo = (lang: string | null | undefined) => cleanText(lang ?? "", 40) || null;

const cleanWhisperModel = (model: string) => WHISPER_MODELS.find((m) => m === model) ?? WHISPER_MODELS[0];

export function cleanInput(input: MeetingInput) {
  const title = cleanTitle(input.title);
  return {
    title,
    context: cleanContext(input.context),
    glossary: cleanGlossary(input.glossary),
    language: /^[a-z]{2,3}$/.test(input.language) ? input.language : null,
    whisperModel: cleanWhisperModel(input.whisperModel),
    options: {
      tidy: !!input.options.tidy,
      minutes: !!input.options.minutes,
      minutesLang: cleanMinutesLang(input.options.minutesLang),
      speakers: !!input.options.speakers,
      translateTo: cleanTranslateTo(input.options.translateTo),
      autoTitle: !title,
      bestWhisperOnly: !!input.options.bestWhisperOnly,
    } satisfies MeetingOptions,
  };
}

export function defaultTitle(source: "upload" | "record", sourceName?: string) {
  if (source === "upload" && sourceName) return cleanTitle(sourceName.replace(/\.[^.]+$/, ""));
  return `Rekaman ${fmtDateTime(new Date())}`;
}
