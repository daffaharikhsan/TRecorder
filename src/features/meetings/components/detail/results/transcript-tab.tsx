"use client";

import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { transcriptText } from "@/features/exports/lib/transcript-text";
import { TranscriptRow } from "@/features/meetings/components/detail/results/transcript-row";
import type { MeetingViewData } from "@/features/meetings/types";
import { CopyButton } from "@/shared/ui/copy-button";
import { Panel } from "@/shared/ui/panel";

type Names = Record<string, string>;

/** Segmen yang teks atau nama pembicaranya memuat `q`. */
function searchSegments(segments: MeetingViewData["segments"], names: Names, q: string) {
  const needle = q.trim().toLowerCase();
  if (!needle) return segments;
  const speaker = (label: string | null) => (label ? (names[label] ?? "") : "");
  return segments.filter((s) => `${s.text} ${speaker(s.speakerLabel)}`.toLowerCase().includes(needle));
}

function Legend({ hasSpeakers }: { hasSpeakers: boolean }) {
  return (
    <div className="label-mono mt-4 flex flex-wrap gap-x-5 gap-y-1 text-muted-foreground">
      <span className="flex items-center gap-2"><span className="w-4 border-b-2 border-dotted border-signal" /> Kurang jelas</span>
      <span className="flex items-center gap-2"><span className="size-2 rounded-full border border-dashed border-foreground/60" /> Tidak terdengar</span>
      {hasSpeakers && <span>~ Nama = perkiraan dari teks</span>}
    </div>
  );
}

export function TranscriptTab({ data, names }: { data: MeetingViewData; names: Names }) {
  const { segments } = data;
  const [q, setQ] = useState("");
  const shown = useMemo(() => searchSegments(segments, names, q), [q, segments, names]);
  const long = (segments.at(-1)?.startSec ?? 0) >= 3600;

  return (
    <Panel>
      <div className="flex items-center gap-3">
        <div className="flex flex-1 items-center gap-2 rounded-full border bg-background px-4 py-2.5">
          <Search className="size-4 shrink-0 text-muted-foreground" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari di transkrip…" className="w-full bg-transparent text-sm outline-none" />
        </div>
        <CopyButton text={transcriptText(data)} />
      </div>
      <Legend hasSpeakers={segments.some((s) => s.speakerLabel)} />
      <div className="mt-4 divide-y">
        {shown.map((s) => (
          <TranscriptRow key={s.id} segment={s} names={names} q={q} long={long} />
        ))}
        {!shown.length && <p className="py-6 text-sm text-muted-foreground">Tidak ada yang cocok.</p>}
      </div>
    </Panel>
  );
}
