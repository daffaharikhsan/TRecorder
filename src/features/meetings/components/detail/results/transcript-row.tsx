import { Highlight } from "@/features/meetings/components/detail/results/highlight";
import type { MeetingViewData } from "@/features/meetings/types";
import { fmtTime } from "@/shared/lib/format-time";
import { cn } from "@/shared/lib/utils";

type Segment = MeetingViewData["segments"][number];
type Names = Record<string, string>;

function SpokenText({ segment: s, names, q }: { segment: Segment; names: Names; q: string }) {
  return (
    <div>
      {s.speakerLabel && <div className="label-mono mb-1 text-muted-foreground">~ {names[s.speakerLabel] ?? s.speakerLabel}</div>}
      <span className={cn("leading-relaxed", s.flag === "unclear" && "underline decoration-signal decoration-dotted decoration-2 underline-offset-4")}>
        <Highlight text={s.text} q={q} />
      </span>
      {s.flag === "unclear" && (
        <span className="label-mono ml-2 rounded-full border border-signal/50 px-2 py-0.5 text-[10px] text-signal">Kurang jelas</span>
      )}
    </div>
  );
}

function InaudibleMark({ segment: s }: { segment: Segment }) {
  return (
    <span className="label-mono w-fit rounded-full border border-dashed px-3 py-1 text-muted-foreground">
      [Tidak terdengar ~{Math.round(s.endSec - s.startSec)} dtk]
    </span>
  );
}

type Props = {
  segment: Segment;
  names: Names;
  /** Kata yang dicari, untuk disorot. */
  q: string;
  /** Rapat ≥ 1 jam: timestamp memakai jam. */
  long: boolean;
};

export function TranscriptRow({ segment: s, names, q, long }: Props) {
  return (
    <div className={cn("grid gap-3 py-3", long ? "grid-cols-[5.5rem_1fr]" : "grid-cols-[4.5rem_1fr]")}>
      <span className="label-mono pt-1 text-muted-foreground">{fmtTime(s.startSec, long)}</span>
      {s.flag === "inaudible" ? <InaudibleMark segment={s} /> : <SpokenText segment={s} names={names} q={q} />}
    </div>
  );
}
