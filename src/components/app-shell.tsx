"use client";

import Link from "next/link";
import { createContext, useContext, useEffect, useState } from "react";
import { Menu, Plus, X } from "lucide-react";
import { Brand } from "@/components/nd";

const DrawerContext = createContext<() => void>(() => {});
/** Menutup laci riwayat (HP) setelah berpindah halaman. */
export const useCloseDrawer = () => useContext(DrawerContext);

function NewButton({ onClick }: { onClick?: () => void }) {
  return (
    <Link
      href="/"
      onClick={onClick}
      className="label-mono flex items-center justify-center gap-2 rounded-full bg-foreground py-3.5 text-background"
    >
      <Plus className="size-4" /> Rapat baru
    </Link>
  );
}

export function AppShell({ list, children }: { list: React.ReactNode; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);
  return (
    <DrawerContext.Provider value={() => setOpen(false)}>
    <div className="dot-grid min-h-dvh">
      {/* Header HP */}
      <div className="sticky top-0 z-20 flex items-center justify-between bg-background/85 px-4 py-3 backdrop-blur lg:hidden">
        <Link href="/"><Brand /></Link>
        <button onClick={() => setOpen(true)} className="grid size-10 place-items-center rounded-full border" aria-label="Riwayat rapat">
          <Menu className="size-4" />
        </button>
      </div>

      {/* Laci riwayat (HP) */}
      {open && (
        <div className="fixed inset-0 z-30 flex bg-background/60 backdrop-blur-sm lg:hidden" onClick={() => setOpen(false)}>
          <aside
            role="dialog"
            aria-modal
            aria-label="Riwayat rapat"
            className="ml-auto flex h-full w-[85%] max-w-sm flex-col gap-4 border-l bg-background p-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <Brand />
              <button onClick={() => setOpen(false)} className="grid size-10 place-items-center rounded-full border" aria-label="Tutup">
                <X className="size-4" />
              </button>
            </div>
            <NewButton onClick={() => setOpen(false)} />
            {list}
          </aside>
        </div>
      )}

      <div className="mx-auto flex max-w-7xl gap-8 p-4 md:p-6">
        <aside className="sticky top-6 hidden h-[calc(100dvh-3rem)] w-72 shrink-0 flex-col gap-4 lg:flex">
          <Link href="/" className="px-2 pt-1"><Brand /></Link>
          <NewButton />
          {list}
        </aside>
        <main className="min-w-0 flex-1 pb-16">{children}</main>
      </div>
    </div>
    </DrawerContext.Provider>
  );
}
