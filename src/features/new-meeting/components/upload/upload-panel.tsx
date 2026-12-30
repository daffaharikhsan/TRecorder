"use client";

import { FileAudio, X } from "lucide-react";
import { FileDropzone } from "@/features/new-meeting/components/upload/file-dropzone";
import { fmtMB } from "@/shared/lib/format-size";
import { Label } from "@/shared/ui/label";
import { Panel } from "@/shared/ui/panel";

function PickedFile({ file, busy, onRemove }: { file: File; busy: boolean; onRemove: () => void }) {
  return (
    <div className="mt-4 flex items-center gap-3 rounded-2xl bg-secondary p-3.5">
      <span className="grid size-10 place-items-center rounded-full bg-card">
        <FileAudio className="size-4" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-medium">{file.name}</div>
        <div className="label-mono mt-0.5 text-muted-foreground">{fmtMB(file.size)}</div>
      </div>
      <button onClick={onRemove} disabled={busy} className="text-muted-foreground hover:text-foreground" aria-label="Hapus file">
        <X className="size-4" />
      </button>
    </div>
  );
}

type Props = { file: File | null; busy: boolean; onPick: (file: File | null) => void };

export function UploadPanel({ file, busy, onPick }: Props) {
  return (
    <Panel className="flex flex-col">
      <Label>Unggah file</Label>
      <FileDropzone busy={busy} onPick={onPick} />
      {file && <PickedFile file={file} busy={busy} onRemove={() => onPick(null)} />}
    </Panel>
  );
}
