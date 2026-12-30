"use client";

import { useEffect } from "react";
import type { Phase } from "@/features/new-meeting/lib/phase";
import { setLeaveWarning } from "@/shared/lib/leave-guard";

const UPLOADING = "Unggahan sedang berjalan. Tinggalkan halaman ini?";
const RECORDING =
  "Rekaman sedang berjalan. Tinggalkan halaman? Rekaman akan dihentikan; bagian yang sudah tersimpan tetap diproses.";

/** Minta konfirmasi sebelum halaman ditinggalkan selama ada proses. */
export function useLeaveWarning(phase: Phase) {

  useEffect(() => {
    if (phase === "idle") return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    // Link di dalam aplikasi (riwayat, keluar) juga minta konfirmasi.
    setLeaveWarning(phase === "processing" ? UPLOADING : RECORDING);
    return () => {
      window.removeEventListener("beforeunload", warn);
      setLeaveWarning(null);
    };
  }, [phase]);
}
