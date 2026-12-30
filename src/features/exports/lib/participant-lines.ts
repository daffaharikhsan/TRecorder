import type { ExportData } from "../types.ts";

export function participantLines(d: Pick<ExportData, "participants">) {
  return d.participants
    .filter((p) => p.name || p.role)
    .map((p) => `${p.name ?? p.speakerLabel ?? "?"}${p.role ? ` — ${p.role}` : ""}`);
}
