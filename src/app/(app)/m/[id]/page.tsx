import { notFound } from "next/navigation";
import { Suspense } from "react";
import { MeetingView, type MeetingViewData } from "@/components/meeting-view";
import { getMeetingDetail } from "@/lib/meetings";

async function MeetingContent({ params }: { params: PageProps<"/m/[id]">["params"] }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const d = await getMeetingDetail(id);
  if (!d) notFound();

  const { meeting: m } = d;
  const data: MeetingViewData = {
    id: m.id,
    title: m.title,
    status: m.status,
    error: m.error,
    createdAt: m.createdAt.toISOString(),
    durationSec: m.durationSec,
    whisperModel: m.whisperModel,
    rawText: m.rawText,
    context: m.context,
    glossary: m.glossary,
    options: m.options,
    chunks: d.chunks.map((c) => ({ idx: c.idx, status: c.status, rawText: c.rawText, error: c.error })),
    steps: d.steps.map((s) => ({ step: s.step, status: s.status, detail: s.detail, state: s.state ?? null })),
    segments: d.segments,
    participants: d.participants,
    minutes: d.minutes,
    tidy: d.tidy,
    translation: d.translation,
  };
  return <MeetingView key={m.id} data={data} />;
}

function MeetingSkeleton() {
  return (
    <div className="space-y-5" aria-hidden>
      <div className="h-4 w-64 rounded-full bg-card" />
      <div className="h-9 w-96 max-w-full rounded-full bg-card" />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => <div key={i} className="h-28 rounded-3xl border bg-card" />)}
      </div>
      <div className="h-96 rounded-[28px] border bg-card" />
    </div>
  );
}

export default function MeetingPage({ params }: PageProps<"/m/[id]">) {
  return (
    <Suspense fallback={<MeetingSkeleton />}>
      <MeetingContent params={params} />
    </Suspense>
  );
}
