"use client";

import { Download } from "lucide-react";

const FORMATS = [
  ["docx", "Word (.docx)", "Notulen + teks"],
  ["md", "Markdown", "Notulen + teks"],
  ["txt", "Teks (.txt)", "Transkrip ber-timestamp"],
  ["srt", "Subtitle (.srt)", "Transkrip ber-timestamp"],
] as const;

export function DownloadMenu({ id }: { id: string }) {
  return (
    <details className="group relative">
      <summary className="flex h-10 cursor-pointer list-none items-center gap-2 rounded-full border px-4 text-sm [&::-webkit-details-marker]:hidden">
        <Download className="size-3.5" /> Unduh
      </summary>
      <div className="absolute right-0 z-20 mt-2 w-60 overflow-hidden rounded-2xl border bg-popover p-1 shadow-xl">
        {FORMATS.map(([f, label, desc]) => (
          <a
            key={f}
            href={`/api/meetings/${id}/export?format=${f}`}
            onClick={(e) => e.currentTarget.closest("details")?.removeAttribute("open")}
            className="block rounded-xl px-3 py-2.5 hover:bg-secondary"
          >
            <div className="text-sm">{label}</div>
            <div className="label-mono text-muted-foreground">{desc}</div>
          </a>
        ))}
      </div>
    </details>
  );
}
