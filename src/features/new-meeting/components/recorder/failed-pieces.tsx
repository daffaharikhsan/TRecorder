"use client";

import { useEffect, useMemo } from "react";
import { Download, RotateCw } from "lucide-react";
import type { FailedPiece } from "@/features/new-meeting/hooks/use-piece-uploads";
import { fmtMB } from "@/shared/lib/format-size";
import { GhostButton } from "@/shared/ui/ghost-button";

/** Link unduh cadangan; object URL dibuat sekali dan dilepas saat tidak dipakai. */
function FailedLink({ file }: { file: File }) {
  const url = useMemo(() => URL.createObjectURL(file), [file]);
  useEffect(() => () => URL.revokeObjectURL(url), [url]);
  return (
    <a href={url} download={file.name} className="label-mono flex items-center gap-2 text-muted-foreground hover:text-foreground">
      <Download className="size-3.5" /> {file.name} · {fmtMB(file.size)}
    </a>
  );
}

type Props = {
  pieces: FailedPiece[];
  /** Rekaman sudah selesai dan menunggu keputusan pengguna. */
  reviewing: boolean;
  onRetry: () => void;
  onSkip: () => void;
};

/** Bagian rekaman yang gagal terunggah: unduh, coba lagi, atau lewati. */
export function FailedPieces({ pieces, reviewing, onRetry, onSkip }: Props) {
  if (!pieces.length) return null;
  const skip = () => {
    if (confirm("Proses rapat tanpa bagian yang gagal? Pastikan sudah diunduh sebagai cadangan.")) onSkip();
  };
  return (
    <div className="mt-4 space-y-2 rounded-2xl border border-signal/40 p-3">
      <div className="label-mono text-signal">Gagal terunggah — unduh sebagai cadangan</div>
      {pieces.map((f) => (
        <FailedLink key={f.file.name + f.offset} file={f.file} />
      ))}
      {reviewing && (
        <div className="flex flex-wrap gap-2 pt-2">
          <GhostButton onClick={onRetry}>
            <RotateCw className="size-3.5" /> Coba unggah lagi
          </GhostButton>
          <GhostButton onClick={skip}>
            Proses tanpa bagian ini
          </GhostButton>
        </div>
      )}
    </div>
  );
}
