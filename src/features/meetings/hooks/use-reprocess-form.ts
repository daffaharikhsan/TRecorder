"use client";

import { useState } from "react";
import type { MeetingViewData, ReprocessInput } from "@/features/meetings/types";

type Steps = ReprocessInput["steps"];

/** Isian dialog "Proses ulang", diawali dari pilihan rapat ini. */
export function useReprocessForm(data: MeetingViewData) {
  const [steps, setSteps] = useState<Steps>({ speakers: false, tidy: false, minutes: true, translate: false });
  const [minutesLang, setMinutesLang] = useState(data.options.minutesLang);
  const [translateTo, setTranslateTo] = useState(data.options.translateTo ?? "Indonesia");
  const [context, setContext] = useState(data.context ?? "");
  const [glossary, setGlossary] = useState(data.glossary ?? "");
  const setStep = (step: keyof Steps, on: boolean) => setSteps((s) => ({ ...s, [step]: on }));
  const toInput = (): ReprocessInput => ({
    steps,
    minutesLang,
    translateTo,
    context,
    glossary: glossary.split(",").map((t) => t.trim()).filter(Boolean),
  });

  return {
    steps, setStep,
    minutesLang, setMinutesLang,
    translateTo, setTranslateTo,
    context, setContext,
    glossary, setGlossary,
    hasSelection: Object.values(steps).some(Boolean),
    toInput,
  };
}
