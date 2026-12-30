"use client";

import { X } from "lucide-react";
import type { Terms } from "@/features/new-meeting/hooks/use-terms";

/** Isian daftar istilah: Enter atau koma menambah satu istilah. */
export function TermsInput({ terms }: { terms: Terms }) {
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key !== "Enter" && e.key !== ",") return;
    e.preventDefault();
    terms.commit();
  };
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-2xl border bg-background p-2">
      {terms.list.map((t) => (
        <span key={t} className="flex items-center gap-1.5 rounded-full bg-secondary px-3 py-1 text-sm">
          {t}
          <button type="button" onClick={() => terms.remove(t)} aria-label={`Hapus ${t}`}>
            <X className="size-3 text-muted-foreground" />
          </button>
        </span>
      ))}
      <input
        value={terms.draft}
        onChange={(e) => terms.setDraft(e.target.value)}
        onKeyDown={onKeyDown}
        onBlur={terms.commit}
        placeholder="Nama produk, singkatan, jargon…"
        className="min-w-40 flex-1 bg-transparent px-2 py-1 text-sm outline-none"
      />
    </div>
  );
}
