"use client";

import type { MeetingForm } from "@/features/new-meeting/hooks/use-meeting-form";
import { WHISPER_CHOICES } from "@/features/new-meeting/lib/whisper-choices";
import { Pill } from "@/shared/ui/pill";

/** Pilihan model transkripsi. */
export function WhisperPicker({ form, busy }: { form: MeetingForm; busy: boolean }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 py-4">
      <div>
        <div className="font-medium">Model transkripsi</div>
        <div className="text-sm text-muted-foreground">{form.whisper.desc}</div>
      </div>
      <div className="flex flex-wrap gap-2">
        {WHISPER_CHOICES.map((c) => (
          <Pill key={c.label} active={form.whisper.label === c.label} onClick={() => form.setWhisper(c)} disabled={busy}>{c.label}</Pill>
        ))}
      </div>
    </div>
  );
}
