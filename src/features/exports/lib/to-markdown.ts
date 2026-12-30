import type { ExportData } from "../types.ts";
import { headerMeta } from "./header-meta.ts";
import { minutesMarkdown } from "./minutes-markdown.ts";
import { participantLines } from "./participant-lines.ts";
import { transcriptText } from "./transcript-text.ts";

/** Teks rapi bila ada; selain itu transkrip ber-timestamp. */
function bodyLines(d: ExportData) {
  if (d.tidy) return ["## Teks rapi", "", d.tidy.trim(), ""];
  if (d.segments.length) return ["## Transkrip", "", ...transcriptText(d).split("\n").map((l) => `${l}  `), ""];
  return [];
}

function translationLines(t: ExportData["translation"]) {
  if (!t) return [];
  return [`## Terjemahan${t.lang ? ` (${t.lang})` : ""}`, "", t.content.trim(), ""];
}

export function toMarkdown(d: ExportData) {
  const lines = [
    `# ${d.title}`, "", `_${headerMeta(d)}_`, "",
    ...(d.minutes ? [minutesMarkdown(d.minutes, participantLines(d)), ""] : []),
    ...bodyLines(d),
    ...translationLines(d.translation),
  ];
  return lines.join("\n").trim() + "\n";
}
