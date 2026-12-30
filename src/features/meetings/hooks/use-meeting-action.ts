"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { toast } from "sonner";
import { errMsg } from "@/shared/lib/error-message";

const isRedirect = (e: unknown) => e instanceof Error && e.message === "NEXT_REDIRECT";

/** Jalankan server action lalu muat ulang data halaman; kesalahan tampil sebagai notifikasi. */
export function useMeetingAction() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const act = (fn: () => Promise<unknown>, after?: () => void) =>
    startTransition(async () => {
      try {
        await fn();
        after?.();
        router.refresh();
      } catch (e) {
        if (isRedirect(e)) throw e;
        toast.error(errMsg(e));
      }
    });
  return { pending, act };
}
