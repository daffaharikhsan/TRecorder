import { connection } from "next/server";
import { Suspense } from "react";
import { MeetingList } from "@/features/meetings/components/list/meeting-list";
import { MeetingListSkeleton } from "@/features/meetings/components/list/meeting-list-skeleton";
import { listMeetings } from "@/features/meetings/server/list-meetings";
import { loggable } from "@/shared/lib/error-message";
import { AppShell } from "@/shared/layout/app-shell";

async function MeetingListLoader() {
  await connection(); // selalu dimuat saat request, jangan pernah dibekukan saat build
  const meetings = await listMeetings().catch((e) => {
    console.error(loggable(e));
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
