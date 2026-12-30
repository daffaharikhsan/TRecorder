"use client";

import { ArrowRight } from "lucide-react";
import { DetailsPanel } from "@/features/new-meeting/components/form/details-panel";
import { OutputsPanel } from "@/features/new-meeting/components/form/outputs-panel";
import { RecorderPanel } from "@/features/new-meeting/components/recorder/recorder-panel";
import { ProgressPanel } from "@/features/new-meeting/components/upload/progress-panel";
import { UploadPanel } from "@/features/new-meeting/components/upload/upload-panel";
import { useFileUpload } from "@/features/new-meeting/hooks/use-file-upload";
import { useFlow } from "@/features/new-meeting/hooks/use-flow";
import { useMeetingForm } from "@/features/new-meeting/hooks/use-meeting-form";
import { useRecording } from "@/features/new-meeting/hooks/use-recording";
import { Label } from "@/shared/ui/label";
import { PrimaryButton } from "@/shared/ui/primary-button";

export function NewMeeting() {
  const form = useMeetingForm();
  const flow = useFlow();
  const upload = useFileUpload(flow, form.toInput);
  const recording = useRecording(flow, form.toInput);
  const { phase, progress, busy } = flow;
  // Saat konversi/unggah berjalan, isian dikunci agar tidak berubah diam-diam (nilainya dibaca di akhir).
  const locked = phase === "processing" || phase === "starting" || phase === "finishing";

  return (
    <div className="space-y-5">
      <header>
        <Label>Rapat baru</Label>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">Rekam atau unggah</h1>
      </header>
      <div className="grid gap-5 md:grid-cols-2">
        <RecorderPanel phase={phase} recording={recording} />
        <UploadPanel file={upload.file} onPick={upload.setFile} busy={busy} />
      </div>
      <fieldset disabled={locked} className="min-w-0 space-y-5">
        <DetailsPanel form={form} busy={busy} />
        <OutputsPanel form={form} busy={busy} />
      </fieldset>
      {progress && busy && phase !== "recording" && <ProgressPanel progress={progress} />}
      {phase !== "recording" && (
        <div className="flex justify-end">
          <PrimaryButton onClick={upload.start} disabled={!upload.file || busy} className="w-full md:w-auto md:px-10">
            Mulai proses <ArrowRight className="size-4" />
          </PrimaryButton>
        </div>
      )}
    </div>
  );
}
