import type { MeetingViewData } from "@/features/meetings/types";
import { stepLabel } from "@/features/processing/steps/step-labels";
import { cn } from "@/shared/lib/utils";

type Step = MeetingViewData["steps"][number];

function StepDots({ status }: { status: string }) {
  return (
    <span className="flex gap-1" aria-hidden>
      {[0, 1, 2].map((d) => (
        <span
          key={d}
          className={cn(
            "size-1.5 rounded-full",
            status === "done" && "bg-foreground",
            status === "pending" && "bg-foreground/15",
            status === "running" && "bg-signal animate-blink-dot",
            status === "error" && "bg-signal",
          )}
          style={status === "running" ? { animationDelay: `${d * 0.2}s` } : undefined}
        />
      ))}
    </span>
  );
}

function stepDetail(s: Step) {
  if (s.status === "pending") return "—";
  return s.detail || (s.status === "done" ? "Selesai" : "");
}

export function StepRow({ step: s }: { step: Step }) {
  const highlighted = s.status === "running" || s.status === "error";
  return (
    <li className="flex items-center gap-4 border-b py-3.5 last:border-0">
      <StepDots status={s.status} />
      <span className={cn("flex-1", s.status === "pending" && "text-muted-foreground")}>{stepLabel(s.step)}</span>
      <span className={cn("label-mono text-right", highlighted ? "text-signal" : "text-muted-foreground")}>{stepDetail(s)}</span>
    </li>
  );
}
