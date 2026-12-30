"use client";

import type { useReprocessForm } from "@/features/meetings/hooks/use-reprocess-form";
import { MINUTES_LANGS, TRANSLATE_TO } from "@/features/meetings/lib/output-languages";
import type { LlmStep } from "@/features/processing/steps/llm-steps";
import { Pill } from "@/shared/ui/pill";
import { Toggle } from "@/shared/ui/toggle";

type Form = ReturnType<typeof useReprocessForm>;

const STEPS: [LlmStep, string, string][] = [
  ["minutes", "Notulen", "Ringkasan, peserta, keputusan, action item"],
  ["tidy", "Rapikan teks", "Dalam bahasa aslinya"],
  ["speakers", "Label pembicara", "Perkiraan dari pola percakapan"],
  ["translate", "Terjemahan", "Dirapikan sekaligus diterjemahkan"],
];
function MinutesLangPicker({ form }: { form: Form }) {
  return (
    <div className="mt-2 flex gap-2">
      {MINUTES_LANGS.map(([lang, label]) => (
        <Pill key={lang} active={form.minutesLang === lang} onClick={() => form.setMinutesLang(lang)}>
          {label}
        </Pill>
      ))}
    </div>
  );
}

function TranslatePicker({ form }: { form: Form }) {
  return (
    <select value={form.translateTo} onChange={(e) => form.setTranslateTo(e.target.value)} className="field mt-2 w-auto py-2">
      {TRANSLATE_TO.map((l) => (
        <option key={l}>{l}</option>
      ))}
    </select>
  );
}

/** Daftar hasil yang bisa dibuat ulang beserta pilihan bahasanya. */
export function ReprocessSteps({ form }: { form: Form }) {
  return (
    <div className="mt-4 divide-y">
      {STEPS.map(([step, title, desc]) => (
        <div key={step} className="flex items-center justify-between gap-4 py-3.5">
          <div>
            <div className="font-medium">{title}</div>
            <div className="text-sm text-muted-foreground">{desc}</div>
            {step === "minutes" && form.steps.minutes && <MinutesLangPicker form={form} />}
            {step === "translate" && form.steps.translate && <TranslatePicker form={form} />}
          </div>
          <Toggle on={form.steps[step]} onChange={(on) => form.setStep(step, on)} label={title} />
        </div>
      ))}
    </div>
  );
}
