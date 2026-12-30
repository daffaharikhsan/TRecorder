"use client";

import { MINUTES_LANGS, TRANSLATE_TO } from "@/features/meetings/lib/output-languages";
import { OptionRow } from "@/features/new-meeting/components/form/option-row";
import { WhisperPicker } from "@/features/new-meeting/components/form/whisper-picker";
import type { MeetingForm } from "@/features/new-meeting/hooks/use-meeting-form";
import { Label } from "@/shared/ui/label";
import { Panel } from "@/shared/ui/panel";
import { Pill } from "@/shared/ui/pill";

/** Hasil yang dibuat beserta bahasa & model transkripsinya. */
export function OutputsPanel({ form, busy }: { form: MeetingForm; busy: boolean }) {
  const { outputs, toggleOutput } = form;
  return (
    <Panel>
      <Label>Hasil yang dibuat</Label>
      <div className="mt-2 divide-y">
        <OptionRow title="Notulen" desc="Ringkasan, peserta & peran, keputusan, action item" on={outputs.minutes} onChange={toggleOutput("minutes")}>
          {outputs.minutes && (
            <div className="flex gap-2">
              {MINUTES_LANGS.map(([lang, label]) => (
                <Pill key={lang} active={form.minutesLang === lang} onClick={() => form.setMinutesLang(lang)}>{label}</Pill>
              ))}
            </div>
          )}
        </OptionRow>
        <OptionRow title="Rapikan teks" desc="Dalam bahasa aslinya (campuran tetap campuran)" on={outputs.tidy} onChange={toggleOutput("tidy")} />
        <OptionRow title="Label pembicara" badge="Perkiraan" desc="Nyalakan bila perlu nama per baris; bisa juga lewat Proses ulang nanti" on={outputs.speakers} onChange={toggleOutput("speakers")} />
        <OptionRow title="Terjemahkan" desc="Dirapikan sekaligus, semua bagian campuran ikut diterjemahkan" on={outputs.translate} onChange={toggleOutput("translate")}>
          {outputs.translate && (
            <select value={form.translateTo} onChange={(e) => form.setTranslateTo(e.target.value)} className="field w-auto py-2">
              {TRANSLATE_TO.map((l) => <option key={l}>{l}</option>)}
            </select>
          )}
        </OptionRow>
        <WhisperPicker form={form} busy={busy} />
      </div>
    </Panel>
  );
}
