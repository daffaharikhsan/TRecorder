import { Check } from "lucide-react";
import type { ExportMinutes } from "@/features/exports/types";
import { ConfirmTag } from "@/features/meetings/components/detail/results/confirm-tag";
import { Label } from "@/shared/ui/label";
import { Panel } from "@/shared/ui/panel";

export function Decisions({ decisions }: { decisions: ExportMinutes["decisions"] }) {
  if (!decisions.length) return null;
  return (
    <Panel>
      <Label>Keputusan</Label>
      <ul className="mt-3 space-y-2.5">
        {decisions.map((d, i) => (
          <li key={i} className="flex gap-3">
            <Check className="mt-1 size-4 shrink-0 text-muted-foreground" />
            <span>
              {d.text}
              {d.needsConfirmation && <ConfirmTag />}
            </span>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
