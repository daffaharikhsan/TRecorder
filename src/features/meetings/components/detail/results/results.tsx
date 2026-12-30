"use client";

import { useMemo, useState } from "react";
import { MinutesTab } from "@/features/meetings/components/detail/results/minutes/minutes-tab";
import { RawTab } from "@/features/meetings/components/detail/results/raw-tab";
import { ResultStats } from "@/features/meetings/components/detail/results/result-stats";
import { TextTab } from "@/features/meetings/components/detail/results/text-tab";
import { TranscriptTab } from "@/features/meetings/components/detail/results/transcript-tab";
import type { MeetingViewData } from "@/features/meetings/types";
import { namesOf } from "@/shared/lib/speaker-names";
import { Pill } from "@/shared/ui/pill";

type Tab = "Notulen" | "Teks rapi" | "Transkrip" | "Teks asli" | "Terjemahan";

/** Tab yang punya isi; transkrip & teks asli selalu ada. */
function availableTabs(data: MeetingViewData) {
  const tabs: Tab[] = [];
  if (data.minutes) tabs.push("Notulen");
  if (data.translation) tabs.push("Terjemahan");
  if (data.tidy) tabs.push("Teks rapi");
  return [...tabs, "Transkrip", "Teks asli"] as Tab[];
}

/** Selama transkripsi berjalan, teks asli disusun dari potongan yang sudah selesai. */
const rawTextOf = (data: MeetingViewData) => data.rawText ?? data.chunks.map((c) => c.rawText?.trim()).filter(Boolean).join(" ");

type Props = { data: MeetingViewData; onToggle: (id: number, done: boolean) => void };

export function Results({ data, onToggle }: Props) {
  const tabs = availableTabs(data);
  const [picked, setTab] = useState<Tab | null>(null);
  const tab = picked && tabs.includes(picked) ? picked : tabs[0];
  const names = useMemo(() => namesOf(data.participants), [data.participants]);

  return (
    <>
      <ResultStats data={data} />
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:px-0">
        {tabs.map((t) => (
          <Pill key={t} active={tab === t} onClick={() => setTab(t)}>
            {t}
          </Pill>
        ))}
      </div>
      {tab === "Notulen" && data.minutes && <MinutesTab data={data} minutes={data.minutes} onToggle={onToggle} />}
      {tab === "Teks rapi" && data.tidy && (
        <TextTab label="Teks rapi" hint="Paragraf & tanda baca dirapikan, isi tidak diringkas." text={data.tidy} />
      )}
      {tab === "Transkrip" && <TranscriptTab data={data} names={names} />}
      {tab === "Teks asli" && <RawTab text={rawTextOf(data)} partial={data.status !== "done"} />}
      {tab === "Terjemahan" && data.translation && (
        <TextTab label={`Terjemahan · ${data.translation.lang ?? ""}`} hint="Dirapikan & diterjemahkan dari transkrip; nama dan istilah dibiarkan asli." text={data.translation.content} />
      )}
    </>
  );
}
