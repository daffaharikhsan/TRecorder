import type { ExportData } from "@/features/exports/types";
import { Label } from "@/shared/ui/label";
import { Panel } from "@/shared/ui/panel";

export function Participants({ people }: { people: ExportData["participants"] }) {
  const known = people.filter((p) => p.name || p.role);
  if (!known.length) return null;
  return (
    <Panel>
      <Label className="flex items-center gap-2">
        Peserta <span className="rounded-full bg-secondary px-2 py-0.5 text-[10px]">Perkiraan</span>
      </Label>
      <ul className="mt-3 space-y-2.5">
        {known.map((p, i) => (
          <li key={i} className="flex items-baseline justify-between gap-3">
            <span>{p.name ?? p.speakerLabel}</span>
            <span className="label-mono text-right text-muted-foreground">{p.role ?? "—"}</span>
          </li>
        ))}
      </ul>
      <p className="mt-4 text-xs text-muted-foreground">Ditebak dari isi percakapan, bukan dari suara.</p>
    </Panel>
  );
}
