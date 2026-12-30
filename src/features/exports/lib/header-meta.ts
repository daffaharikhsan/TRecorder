import { fmtDateTime } from "../../../shared/lib/format-date.ts";
import { fmtTime } from "../../../shared/lib/format-time.ts";
import type { ExportData } from "../types.ts";

/** "30 Desember 2026 pukul 14.05 · Durasi 01:30:00" */
export function headerMeta(d: Pick<ExportData, "createdAt" | "durationSec">) {
  const date = fmtDateTime(new Date(d.createdAt), "long");
  return d.durationSec ? `${date} · Durasi ${fmtTime(d.durationSec)}` : date;
}
