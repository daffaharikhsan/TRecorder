"use client";

import { FailedPieces } from "@/features/new-meeting/components/recorder/failed-pieces";
import { GlyphBars } from "@/features/new-meeting/components/recorder/glyph-bars";
import { RecorderControls } from "@/features/new-meeting/components/recorder/recorder-controls";
import type { Phase } from "@/features/new-meeting/lib/phase";
import type { Recording } from "@/features/new-meeting/hooks/use-recording";
import { fmtTime } from "@/shared/lib/format-time";
import { cn } from "@/shared/lib/utils";
import { Label } from "@/shared/ui/label";
import { Panel } from "@/shared/ui/panel";
import { Toggle } from "@/shared/ui/toggle";

function RecIndicator({ paused }: { paused: boolean }) {
  return (
    <span className={cn("label-mono flex items-center gap-2", paused ? "text-muted-foreground" : "text-signal")}>
      <span className={cn("size-2 rounded-full", paused ? "bg-muted-foreground" : "bg-signal animate-blink-dot")} />
      {paused ? "Jeda" : "Rec"}
    </span>
  );
}

export function RecorderPanel({ phase, recording }: { phase: Phase; recording: Recording }) {
  const { level, elapsed, paused, failed, tab, retry, finish } = recording;
  const active = phase === "recording";
  const busy = phase !== "idle";
  return (
    <Panel className="flex flex-col">
      <div className="flex items-center justify-between">
        <Label>Rekam</Label>
        {active && <RecIndicator paused={paused} />}
      </div>
      <div className="mt-6 font-dot text-6xl font-extrabold tracking-wider md:text-7xl">{fmtTime(elapsed)}</div>
      <div className="mt-6">
        <GlyphBars levelRef={level} active={active && !paused} />
      </div>
      {tab.supported && (
        <div className="mt-6 flex items-center justify-between gap-3 border-t pt-4">
          <span className="text-sm">Sertakan audio tab (rapat online)</span>
          <Toggle on={tab.include} onChange={tab.setInclude} disabled={busy} label="Sertakan audio tab" />
        </div>
      )}
      <RecorderControls active={active} busy={busy} recording={recording} />
      <FailedPieces pieces={failed} reviewing={phase === "review"} onRetry={retry} onSkip={finish} />
    </Panel>
  );
}
