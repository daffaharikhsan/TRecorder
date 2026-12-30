// Notulen sebagai Markdown (murni, dipakai server & klien).
import type { ExportMinutes } from "../types.ts";

type ActionItem = ExportMinutes["actionItems"][number];

export const CONFIRM = "(perlu konfirmasi)";

/** "PIC: Budi · Tenggat: Jumat" */
export const actionMeta = (a: ActionItem) => [a.pic && `PIC: ${a.pic}`, a.due && `Tenggat: ${a.due}`].filter(Boolean).join(" · ");

const confirmMark = (needed: boolean) => (needed ? ` ${CONFIRM}` : "");
const bullets = (items: string[]) => items.map((t) => `- ${t}`);

/** Satu bagian "## judul" diikuti baris kosong; kosong bila tidak ada isi. */
const section = (title: string, lines: string[]) => (lines.length ? [`## ${title}`, "", ...lines, ""] : []);

function topicLines(topics: ExportMinutes["topics"]) {
  return topics.flatMap((t) => [`### ${t.title}`, "", ...bullets(t.points), ""]);
}

function actionLine(a: ActionItem) {
  const meta = actionMeta(a);
  return `- [${a.done ? "x" : " "}] ${a.task}${meta ? ` — ${meta}` : ""}${confirmMark(a.needsConfirmation)}`;
}

/** Notulen sebagai Markdown (tanpa judul). */
export function minutesMarkdown(m: ExportMinutes, people: string[] = []) {
  return [
    ...section("Ringkasan", [m.summary.trim()]),
    ...section("Peserta (perkiraan)", bullets(people)),
    // Tiap topik sudah diakhiri baris kosong.
    ...section("Pembahasan", topicLines(m.topics)).slice(0, -1),
    ...section("Keputusan", bullets(m.decisions.map((d) => d.text + confirmMark(d.needsConfirmation)))),
    ...section("Action item", m.actionItems.map(actionLine)),
    ...section("Pertanyaan terbuka", bullets(m.openQuestions)),
  ]
    .join("\n")
    .trim();
}
