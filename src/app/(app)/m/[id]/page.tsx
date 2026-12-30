import { notFound } from "next/navigation";
import { Suspense } from "react";
import { MeetingSkeleton } from "@/features/meetings/components/detail/meeting-skeleton";
import { MeetingView } from "@/features/meetings/components/detail/meeting-view";
import { isMeetingId } from "@/features/meetings/lib/meeting-id";
import { getMeetingDetail } from "@/features/meetings/server/get-meeting-detail";
import { toViewData } from "@/features/meetings/server/meeting-mappers";

async function MeetingContent({ params }: { params: PageProps<"/m/[id]">["params"] }) {
  const { id } = await params;
  if (!isMeetingId(id)) notFound();
  const detail = await getMeetingDetail(id);
  if (!detail) notFound();
  return <MeetingView key={id} data={toViewData(detail)} />;
}
export default function MeetingPage({ params }: PageProps<"/m/[id]">) {
  return (
    <Suspense fallback={<MeetingSkeleton />}>
      <MeetingContent params={params} />
    </Suspense>
  );
}
