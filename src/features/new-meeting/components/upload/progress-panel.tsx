import type { Progress } from "@/features/new-meeting/hooks/use-flow";
import { DotProgress } from "@/shared/ui/dot-progress";
import { Label } from "@/shared/ui/label";
import { Panel } from "@/shared/ui/panel";

export function ProgressPanel({ progress }: { progress: Progress }) {
  return (
    <Panel className="space-y-4">
      <div className="flex items-baseline justify-between">
        <Label>{progress.label}</Label>
        <span className="font-dot text-3xl font-extrabold">{Math.round(progress.ratio * 100)}%</span>
      </div>
      <DotProgress value={progress.ratio} />
      <p className="text-sm text-muted-foreground">Jangan tutup halaman ini sampai unggahan selesai.</p>
    </Panel>
  );
}
