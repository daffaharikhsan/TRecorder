import type { ExportMinutes } from "@/features/exports/types";
import { Label } from "@/shared/ui/label";
import { Panel } from "@/shared/ui/panel";

export function Topics({ topics }: { topics: ExportMinutes["topics"] }) {
  if (!topics.length) return null;
  return (
    <Panel>
      <Label>Pembahasan</Label>
      <div className="mt-3 divide-y">
        {topics.map((t, i) => (
          <div key={i} className="py-4 first:pt-1 last:pb-0">
            <div className="font-medium">
              <span className="label-mono mr-3 text-muted-foreground">{String(i + 1).padStart(2, "0")}</span>
              {t.title}
            </div>
            <ul className="mt-2 list-disc space-y-1 pl-10 text-sm text-muted-foreground marker:text-foreground/30">
              {t.points.map((p, j) => (
                <li key={j}>{p}</li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </Panel>
  );
}
