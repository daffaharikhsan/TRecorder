"use client";

import { useState } from "react";
import type { MeetingInput } from "@/features/meetings/types";
import { useTerms } from "@/features/new-meeting/hooks/use-terms";
import { DEFAULT_WHISPER, type WhisperChoice } from "@/features/new-meeting/lib/whisper-choices";

export type MeetingForm = ReturnType<typeof useMeetingForm>;

/** Isian & pilihan rapat baru. */
export function useMeetingForm() {
  const [title, setTitle] = useState("");
  const [context, setContext] = useState("");
  const [language, setLanguage] = useState("");
  const [whisper, setWhisper] = useState<WhisperChoice>(DEFAULT_WHISPER);
  const [outputs, setOutputs] = useState({ minutes: true, tidy: false, speakers: false, translate: true });
  const [minutesLang, setMinutesLang] = useState("Indonesia");
  const [translateTo, setTranslateTo] = useState("Indonesia");
  const terms = useTerms();

  const toggleOutput = (k: keyof typeof outputs) => (on: boolean) => setOutputs((o) => ({ ...o, [k]: on }));
  const toInput = (): MeetingInput => ({
    title,
    context,
    glossary: terms.all(),
    language,
    whisperModel: whisper.model,
    options: { ...outputs, bestWhisperOnly: whisper.bestOnly, minutesLang, translateTo: outputs.translate ? translateTo : null },
  });

  return {
    title, setTitle,
    context, setContext,
    language, setLanguage,
    whisper, setWhisper,
    outputs, toggleOutput,
    minutesLang, setMinutesLang,
    translateTo, setTranslateTo,
    terms,
    toInput,
  };
}
