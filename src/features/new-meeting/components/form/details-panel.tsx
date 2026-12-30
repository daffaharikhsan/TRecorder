"use client";

import { TermsInput } from "@/features/new-meeting/components/form/terms-input";
import type { MeetingForm } from "@/features/new-meeting/hooks/use-meeting-form";
import { Field } from "@/shared/ui/field";
import { Label } from "@/shared/ui/label";
import { Panel } from "@/shared/ui/panel";
import { Pill } from "@/shared/ui/pill";

const LANGS = [
  ["", "AUTO"],
  ["id", "ID"],
  ["en", "EN"],
  ["zh", "中文"],
] as const;

export function DetailsPanel({ form, busy }: { form: MeetingForm; busy: boolean }) {
  return (
    <Panel className="space-y-4">
      <Label>Detail rapat</Label>
      <div className="grid gap-4 md:grid-cols-2">
        <Field label="Judul" hint="kosongkan = otomatis">
          <input className="field" value={form.title} onChange={(e) => form.setTitle(e.target.value)} placeholder="mis. Rapat Mingguan Tim Produksi" />
        </Field>
        <Field label="Bahasa rapat">
          <div className="flex gap-2">
            {LANGS.map(([v, l]) => (
              <Pill key={l} active={form.language === v} onClick={() => form.setLanguage(v)} disabled={busy}>{l}</Pill>
            ))}
          </div>
        </Field>
      </div>
      <Field label="Konteks & peserta" hint="membantu notulen & ejaan nama">
        <textarea
          className="field min-h-20"
          value={form.context}
          onChange={(e) => form.setContext(e.target.value)}
          placeholder="Peserta: Andi (Kepala Produksi), Budi (Supervisor)… Agenda: evaluasi mingguan"
        />
      </Field>
      <Field label="Daftar istilah" hint="Enter atau koma untuk menambah">
        <TermsInput terms={form.terms} />
      </Field>
    </Panel>
  );
}
