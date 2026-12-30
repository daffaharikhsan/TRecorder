import { RotateCw } from "lucide-react";
import { StepRow } from "@/features/meetings/components/detail/progress/step-row";
import { overallProgress } from "@/features/meetings/lib/overall-progress";
import type { MeetingViewData } from "@/features/meetings/types";
import { cn } from "@/shared/lib/utils";
import { DotProgress } from "@/shared/ui/dot-progress";
import { GhostButton } from "@/shared/ui/ghost-button";
import { Label } from "@/shared/ui/label";
import { Panel } from "@/shared/ui/panel";

const STEP_ORDER = ["convert", "transcribe", "cleanup", "speakers", "tidy", "minutes", "translate"];

const visibleSteps = (steps: MeetingViewData["steps"]) =>
  steps.filter((s) => s.status !== "skipped").sort((a, b) => STEP_ORDER.indexOf(a.step) - STEP_ORDER.indexOf(b.step));

type Props = {
  data: MeetingViewData;
  note: string | null;
  pending: boolean;
  onRetry: () => void;
};

export function ProgressPanel({ data, note, pending, onRetry }: Props) {
  const ratio = overallProgress(data);
  const failed = data.status === "error";
  return (
    <div className="grid gap-5 md:grid-cols-[1fr_1.3fr]">
      <Panel className="flex flex-col justify-between">
        <Label>{failed ? "Terhenti" : "Progres"}</Label>
        <div className={cn("my-8 font-dot text-8xl font-extrabold", failed && "text-signal")}>
          {Math.round(ratio * 100)}%
        </div>
        <DotProgress value={ratio} />
        <p className="mt-6 text-sm text-muted-foreground">
          Tab boleh ditutup dan perangkat boleh dikunci. Proses tetap berjalan di server.
        </p>
      </Panel>
      <Panel>
        <Label>Langkah</Label>
        <ol className="mt-3">
          {visibleSteps(data.steps).map((s) => (
            <StepRow key={s.step} step={s} />
          ))}
        </ol>
        {note && <div className="label-mono mt-4 rounded-2xl bg-secondary px-4 py-3 text-muted-foreground">{note}</div>}
        {failed && (
          <div className="mt-4 space-y-3">
            <p className="text-sm text-signal">{data.error}</p>
            <GhostButton disabled={pending} onClick={onRetry}>
              <RotateCw className="size-3.5" /> Coba lagi
            </GhostButton>
          </div>
        )}
      </Panel>
    </div>
  );
}
