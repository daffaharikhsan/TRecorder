"use client";

import Link from "next/link";
import { useCallback, useState } from "react";
import { useEscapeKey } from "@/shared/hooks/use-escape-key";
import { DrawerContext } from "@/shared/layout/drawer-context";
import { HistoryDrawer } from "@/shared/layout/history-drawer";
import { MobileHeader } from "@/shared/layout/mobile-header";
import { NewMeetingLink } from "@/shared/layout/new-meeting-link";
import { Brand } from "@/shared/ui/brand";

export function AppShell({ list, children }: { list: React.ReactNode; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  useEscapeKey(close, open);
  return (
    <DrawerContext.Provider value={close}>
      <div className="dot-grid min-h-dvh">
        <MobileHeader onOpenHistory={() => setOpen(true)} />
        {open && <HistoryDrawer onClose={close}>{list}</HistoryDrawer>}
        <div className="mx-auto flex max-w-7xl gap-8 p-4 md:p-6">
          <aside className="sticky top-6 hidden h-[calc(100dvh-3rem)] w-72 shrink-0 flex-col gap-4 lg:flex">
            <Link href="/" className="px-2 pt-1"><Brand /></Link>
            <NewMeetingLink />
            {list}
          </aside>
          <main className="min-w-0 flex-1 pb-16">{children}</main>
        </div>
      </div>
    </DrawerContext.Provider>
  );
}
