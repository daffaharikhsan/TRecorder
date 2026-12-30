"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCloseDrawer } from "@/shared/layout/drawer-context";
import { fmtShortDate } from "@/shared/lib/format-date";
import { fmtTime } from "@/shared/lib/format-time";
import { confirmLeave } from "@/shared/lib/leave-guard";
import { cn } from "@/shared/lib/utils";
import { StatusDot } from "@/shared/ui/status-dot";

export type MeetingItem = { id: string; title: string; createdAt: string; durationSec: number | null; status: string };

export function MeetingListItem({ meeting: m }: { meeting: MeetingItem }) {
  const closeDrawer = useCloseDrawer();
  const active = usePathname() === `/m/${m.id}`;
  const onClick = (e: React.MouseEvent) => {
    if (!confirmLeave()) return e.preventDefault();
    closeDrawer();
  };
  return (
    <Link
      href={`/m/${m.id}`}
      onClick={onClick}
      className={cn(
        "flex items-center gap-3 rounded-2xl border border-transparent px-3 py-3 transition-colors hover:bg-card",
        active && "border-border bg-card",
      )}
    >
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-medium">{m.title}</div>
        <div className="label-mono mt-1 flex items-center gap-2 text-muted-foreground">
          <StatusDot status={m.status} /> {fmtShortDate(new Date(m.createdAt))}
        </div>
      </div>
      {m.durationSec ? (
        <span className="font-dot text-lg font-semibold text-muted-foreground">
          {fmtTime(m.durationSec).slice(0, 5)}
        </span>
      ) : null}
    </Link>
  );
}
