import type { MeetingViewData } from "@/features/meetings/types";
import { fmtTime } from "@/shared/lib/format-time";
import { Label } from "@/shared/ui/label";

function Stat({ label, value, signal }: { label: string; value: string; signal?: boolean }) {
  return (
    <div className="rounded-3xl border bg-card p-4">
      <Label className="flex items-center gap-2">
        {signal && <span className="size-1.5 rounded-full bg-signal" />} {label}
      </Label>
      <div className="mt-3 font-dot text-4xl font-extrabold">{value}</div>
    </div>
  );
}

export function ResultStats({ data }: { data: MeetingViewData }) {
  const speakers = new Set(data.segments.map((s) => s.speakerLabel).filter(Boolean)).size;
  const unclear = data.segments.filter((s) => s.flag !== "ok").length;
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
      <Stat label="Durasi" value={data.durationSec ? fmtTime(data.durationSec).slice(0, 5) : "—"} />
      <Stat label="Pembicara" value={speakers ? `~${speakers}` : "—"} />
      <Stat label="Action item" value={data.minutes ? String(data.minutes.actionItems.length) : "—"} />
      <Stat label="Kurang jelas" value={String(unclear)} signal />
    </div>
  );
}
