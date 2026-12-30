"use client";

import { useEffect } from "react";

/** Daftarkan service worker (hanya produksi) agar bisa dipasang sebagai PWA & punya halaman offline. */
export function SwRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {});
  }, []);
  return null;
}
