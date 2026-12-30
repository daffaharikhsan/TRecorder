"use client";

import { useState } from "react";
import { Upload } from "lucide-react";
import { cn } from "@/shared/lib/utils";

type Props = { busy: boolean; onPick: (file: File) => void };

export function FileDropzone({ busy, onPick }: Props) {
  const [dragOver, setDragOver] = useState(false);
  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files[0];
    if (!busy && file) onPick(file);
  };
  return (
    <label
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={onDrop}
      className={cn(
        "dot-grid mt-4 flex flex-1 cursor-pointer flex-col items-center justify-center gap-3 rounded-3xl border-2 border-dashed p-8 text-center transition-colors hover:border-foreground/40",
        dragOver && "border-foreground/60",
        busy && "pointer-events-none opacity-40",
      )}
    >
      <input
        type="file"
        accept="audio/*,video/*,.m4a,.opus,.aac,.flac,.amr"
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.[0]) onPick(e.target.files[0]);
          e.target.value = ""; // agar memilih file yang sama lagi tetap terdeteksi
        }}
      />
      <span className="grid size-14 place-items-center rounded-full border bg-card">
        <Upload className="size-5" />
      </span>
      <span className="label-mono">Pilih / seret file audio</span>
      <span className="text-xs text-muted-foreground">mp3 · m4a · wav · ogg · webm · mp4 — ukuran bebas</span>
    </label>
  );
}
