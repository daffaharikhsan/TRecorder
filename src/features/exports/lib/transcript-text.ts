// Transkrip sebagai teks (murni, dipakai server & klien).
import { fmtTime } from "../../../shared/lib/format-time.ts";
import { namesOf } from "../../../shared/lib/speaker-names.ts";
import type { ExportData, ExportSegment } from "../types.ts";

/** "Budi: teks [kurang jelas]" atau "[tidak terdengar]". */
export function segmentText(s: ExportSegment, names: Record<string, string>) {
  if (s.flag === "inaudible") return "[tidak terdengar]";
  const who = s.speakerLabel ? `${names[s.speakerLabel] ?? s.speakerLabel}: ` : "";
  return `${who}${s.text.trim()}${s.flag === "unclear" ? " [kurang jelas]" : ""}`;
}

export function transcriptText(d: Pick<ExportData, "segments" | "participants">) {
  const names = namesOf(d.participants);
  return d.segments.map((s) => `[${fmtTime(s.startSec)}] ${segmentText(s, names)}`).join("\n");
}
