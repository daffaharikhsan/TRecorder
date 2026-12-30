"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

const KEEP_ALIVE_MS = 60_000;
const POLL_MS = 4000;

type Ensured = { unauthorized?: boolean; problem: string | null };

/** Minta server memastikan proses rapat ini hidup. */
async function ensureProcessing(id: string): Promise<Ensured> {
  try {
    const res = await fetch(`/api/meetings/${id}/process`, { method: "POST" });
    if (res.status === 401) return { unauthorized: true, problem: null };
    if (res.ok) return { problem: null };
    return { problem: (await res.json().catch(() => null))?.error ?? "Terjadi gangguan, mencoba lagi…" };
  } catch {
    return { problem: "Koneksi terputus, mencoba lagi…" };
  }
}

/**
 * Proses berjalan di server; halaman ini hanya memantau. Sekali saat dibuka dan tiap menit,
 * server diminta memastikan prosesnya hidup (mis. rapat lama yang sempat terhenti).
 */
export function useProcessing(id: string, active: boolean) {
  const router = useRouter();
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    const ensure = async () => {
      const { unauthorized, problem } = await ensureProcessing(id);
      if (cancelled) return;
      if (unauthorized) return router.push("/login");
      setNote(problem);
    };
    void ensure();
    const keepAlive = setInterval(ensure, KEEP_ALIVE_MS);
    const poll = setInterval(() => {
      if (!document.hidden) router.refresh();
    }, POLL_MS);
    return () => {
      cancelled = true;
      clearInterval(keepAlive);
      clearInterval(poll);
    };
  }, [id, active, router]);

  return active ? note : null;
}
