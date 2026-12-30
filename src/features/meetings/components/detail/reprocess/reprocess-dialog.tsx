"use client";

import { X } from "lucide-react";
import { ReprocessSteps } from "@/features/meetings/components/detail/reprocess/reprocess-steps";
import { useReprocessForm } from "@/features/meetings/hooks/use-reprocess-form";
import type { MeetingViewData, ReprocessInput } from "@/features/meetings/types";
import { useEscapeKey } from "@/shared/hooks/use-escape-key";
import { Field } from "@/shared/ui/field";
import { Label } from "@/shared/ui/label";
import { PrimaryButton } from "@/shared/ui/primary-button";

type Props = {
  data: MeetingViewData;
  busy: boolean;
  onClose: () => void;
  onSubmit: (input: ReprocessInput) => void;
};

export function ReprocessDialog({ data, busy, onClose, onSubmit }: Props) {
  const form = useReprocessForm(data);
  useEscapeKey(onClose);

  return (
    <div className="fixed inset-0 z-50 grid place-items-end bg-black/60 backdrop-blur-sm md:place-items-center" onClick={onClose}>
      <div
        role="dialog"
        aria-modal
        aria-label="Proses ulang"
        onClick={(e) => e.stopPropagation()}
        className="max-h-[92dvh] w-full overflow-y-auto rounded-t-[28px] border bg-card p-6 md:max-w-lg md:rounded-[28px]"
      >
        <div className="flex items-center justify-between">
          <Label>Proses ulang</Label>
          <button onClick={onClose} aria-label="Tutup" className="grid size-8 place-items-center rounded-full border">
            <X className="size-4" />
          </button>
        </div>
        <p className="mt-2 text-sm text-muted-foreground">
          Memakai transkrip yang sudah ada. Hasil lama dari langkah yang dipilih akan diganti.
        </p>
        <ReprocessSteps form={form} />
        <div className="mt-4 space-y-4">
          <Field label="Konteks rapat" hint="Agenda, nama peserta & jabatan — membantu notulen dan tebakan pembicara">
            <textarea value={form.context} onChange={(e) => form.setContext(e.target.value)} rows={3} className="field resize-y" />
          </Field>
          <Field label="Istilah khusus" hint="Pisahkan dengan koma">
            <input value={form.glossary} onChange={(e) => form.setGlossary(e.target.value)} className="field" />
          </Field>
        </div>
        <PrimaryButton
          className="mt-6 w-full"
          disabled={busy || !form.hasSelection}
          onClick={() => onSubmit(form.toInput())}
        >
          {busy ? "Memulai…" : "Proses ulang"}
        </PrimaryButton>
      </div>
    </div>
  );
}
