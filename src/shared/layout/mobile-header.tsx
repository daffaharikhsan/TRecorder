"use client";

import Link from "next/link";
import { Menu } from "lucide-react";
import { Brand } from "@/shared/ui/brand";

export function MobileHeader({ onOpenHistory }: { onOpenHistory: () => void }) {
  return (
    <div className="sticky top-0 z-20 flex items-center justify-between bg-background/85 px-4 py-3 backdrop-blur lg:hidden">
      <Link href="/"><Brand /></Link>
      <button onClick={onOpenHistory} className="grid size-10 place-items-center rounded-full border" aria-label="Riwayat rapat">
        <Menu className="size-4" />
      </button>
    </div>
  );
}
