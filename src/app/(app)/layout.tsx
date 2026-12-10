import { connection } from "next/server";
import { Suspense } from "react";
import { AppShell } from "@/components/app-shell";
import { MeetingList, MeetingListSkeleton } from "@/components/meeting-list";
import { listMeetings } from "@/lib/meetings";

async function MeetingListLoader() {
  await connection(); // selalu dimuat saat request, jangan pernah dibekukan saat build
  const meetings = await listMeetings().catch((e) => {
    console.error(e);
    return null;
  });
  if (!meetings) return <p className="label-mono px-3 py-4 text-signal">Gagal memuat riwayat — cek koneksi database.</p>;
  return <MeetingList meetings={meetings.map((m) => ({ ...m, createdAt: m.createdAt.toISOString() }))} />;
}

export default function AppLayout({ children }: LayoutProps<"/">) {
  // Kerangka tampil instan; daftar rapat menyusul setelah data dimuat.
  const list = (
    <Suspense fallback={<MeetingListSkeleton />}>
      <MeetingListLoader />
    </Suspense>
  );
  return <AppShell list={list}>{children}</AppShell>;
}
