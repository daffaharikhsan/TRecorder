import { namesOf } from "../../../shared/lib/speaker-names.ts";
import type { ExportData } from "../types.ts";
import { segmentText } from "./transcript-text.ts";

const srtTime = (sec: number) => {
  const ms = Math.max(0, Math.round(sec * 1000));
  const p = (n: number, w = 2) => String(n).padStart(w, "0");
  return `${p(Math.floor(ms / 3_600_000))}:${p(Math.floor(ms / 60_000) % 60)}:${p(Math.floor(ms / 1000) % 60)},${p(ms % 1000, 3)}`;
};

export function toSrt(d: Pick<ExportData, "segments" | "participants">) {
  const names = namesOf(d.participants);
  return d.segments
    .map((s, i) => {
      const end = Math.max(s.endSec, s.startSec + 0.5);
      return `${i + 1}\n${srtTime(s.startSec)} --> ${srtTime(end)}\n${segmentText(s, names)}\n`;
    })
    .join("\n");
}
