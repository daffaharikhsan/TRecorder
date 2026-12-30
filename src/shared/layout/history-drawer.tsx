"use client";

import { X } from "lucide-react";
import { NewMeetingLink } from "@/shared/layout/new-meeting-link";
import { Brand } from "@/shared/ui/brand";

/** Laci riwayat rapat di HP. */
export function HistoryDrawer({ onClose, children }: { onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-30 flex bg-background/60 backdrop-blur-sm lg:hidden" onClick={onClose}>
      <aside
        role="dialog"
        aria-modal
        aria-label="Riwayat rapat"
        className="ml-auto flex h-full w-[85%] max-w-sm flex-col gap-4 border-l bg-background p-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <Brand />
          <button onClick={onClose} className="grid size-10 place-items-center rounded-full border" aria-label="Tutup">
            <X className="size-4" />
          </button>
        </div>
        <NewMeetingLink onClick={onClose} />
        {children}
      </aside>
    </div>
  );
}
