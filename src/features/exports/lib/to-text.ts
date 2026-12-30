import type { ExportData } from "../types.ts";
import { headerMeta } from "./header-meta.ts";
import { transcriptText } from "./transcript-text.ts";

export function toText(d: ExportData) {
  return `${d.title}\n${headerMeta(d)}\n\n${transcriptText(d)}\n`;
}
