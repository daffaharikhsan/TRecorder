"use client";

import { useState } from "react";
import { Search } from "lucide-react";
import { LogoutButton } from "@/features/auth/components/logout-button";
import { MeetingListItem, type MeetingItem } from "@/features/meetings/components/list/meeting-list-item";
import { Label } from "@/shared/ui/label";

export function MeetingList({ meetings }: { meetings: MeetingItem[] }) {
  const [q, setQ] = useState("");
  const shown = meetings.filter((m) => m.title.toLowerCase().includes(q.toLowerCase()));
  return (
    <>
      <div className="flex items-center gap-2 rounded-full border bg-card px-4 py-2.5">
        <Search className="size-4 shrink-0 text-muted-foreground" />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Cari judul rapat…"
          className="w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
        />
      </div>
      <Label className="px-2 pt-2">Riwayat · {meetings.length}</Label>
      <nav className="-mx-1 flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto pb-2">
        {shown.map((m) => (
          <MeetingListItem key={m.id} meeting={m} />
        ))}
        {!shown.length && <p className="px-3 py-4 text-sm text-muted-foreground">{q ? "Tidak ditemukan." : "Belum ada rapat."}</p>}
      </nav>
      <LogoutButton />
    </>
  );
}
