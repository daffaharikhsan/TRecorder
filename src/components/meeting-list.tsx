"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { LogOut, Search } from "lucide-react";
import { logout } from "@/app/login/actions";
import { Label, StatusDot } from "@/components/nd";
import { fmtTime } from "@/lib/transcript";
import { cn } from "@/lib/utils";
import { useCloseDrawer } from "@/components/app-shell";
import { confirmLeave } from "@/lib/audio/recording-guard";

type Item = { id: string; title: string; createdAt: string; durationSec: number | null; status: string };

const fmtDate = (iso: string) =>
  // Zona waktu tetap agar render server (UTC) dan browser sama → tidak ada hydration mismatch.
  new Intl.DateTimeFormat("id-ID", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" })
    .format(new Date(iso))
    .toUpperCase();

export function MeetingList({ meetings }: { meetings: Item[] }) {
  const onNavigate = useCloseDrawer();
  const pathname = usePathname();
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
        {shown.map((m) => {
          const active = pathname === `/m/${m.id}`;
          return (
            <Link
              key={m.id}
              href={`/m/${m.id}`}
              onClick={(e) => {
                if (!confirmLeave()) return e.preventDefault();
                onNavigate();
              }}
              className={cn(
                "flex items-center gap-3 rounded-2xl border border-transparent px-3 py-3 transition-colors hover:bg-card",
                active && "border-border bg-card",
              )}
            >
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium">{m.title}</div>
                <div className="label-mono mt-1 flex items-center gap-2 text-muted-foreground">
                  <StatusDot status={m.status} /> {fmtDate(m.createdAt)}
                </div>
              </div>
              {m.durationSec ? (
                <span className="font-dot text-lg font-semibold text-muted-foreground">
                  {fmtTime(m.durationSec).slice(0, 5)}
                </span>
              ) : null}
            </Link>
          );
        })}
        {!shown.length && <p className="px-3 py-4 text-sm text-muted-foreground">{q ? "Tidak ditemukan." : "Belum ada rapat."}</p>}
      </nav>
      <form action={logout} onSubmit={(e) => !confirmLeave() && e.preventDefault()}>
        <button className="label-mono flex items-center gap-2 px-3 py-2 text-muted-foreground hover:text-foreground">
          <LogOut className="size-3.5" /> Keluar
        </button>
      </form>
    </>
  );
}

export function MeetingListSkeleton() {
  return (
    <div className="flex flex-col gap-3 px-1 pt-2" aria-hidden>
      <div className="h-10 rounded-full border bg-card" />
      {Array.from({ length: 5 }, (_, i) => (
        <div key={i} className="h-14 rounded-2xl bg-card/60" />
      ))}
    </div>
  );
}
