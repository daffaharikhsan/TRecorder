"use client";

import { LogOut } from "lucide-react";
import { logout } from "@/features/auth/actions";
import { confirmLeave } from "@/shared/lib/leave-guard";

export function LogoutButton() {
  return (
    <form action={logout} onSubmit={(e) => !confirmLeave() && e.preventDefault()}>
      <button className="label-mono flex items-center gap-2 px-3 py-2 text-muted-foreground hover:text-foreground">
        <LogOut className="size-3.5" /> Keluar
      </button>
    </form>
  );
}
