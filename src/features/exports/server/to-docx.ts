import "server-only";
import { Document, HeadingLevel, Packer, Paragraph, TextRun } from "docx";
import { headerMeta } from "@/features/exports/lib/header-meta";
import { CONFIRM, actionMeta } from "@/features/exports/lib/minutes-markdown";
import { participantLines } from "@/features/exports/lib/participant-lines";
import { transcriptText } from "@/features/exports/lib/transcript-text";
import { xmlSafe } from "@/features/exports/lib/xml-safe";
import type { ExportData, ExportMinutes } from "@/features/exports/types";

const h = (text: string, heading: (typeof HeadingLevel)[keyof typeof HeadingLevel] = HeadingLevel.HEADING_2) =>
  new Paragraph({ text, heading, spacing: { before: 240, after: 120 } });
const p = (text: string) => new Paragraph({ children: [new TextRun(text)], spacing: { after: 120 } });
const bullet = (text: string, flag?: boolean) =>
  new Paragraph({
    bullet: { level: 0 },
    children: [new TextRun(text), ...(flag ? [new TextRun({ text: ` ${CONFIRM}`, italics: true, color: "C0392B" })] : [])],
  });

/** Judul bagian + isinya; kosong bila tidak ada isi. */
const section = (title: string, body: Paragraph[]) => (body.length ? [h(title), ...body] : []);
const blocks = (text: string) => text.split(/\n\s*\n/).map((x) => p(x.trim()));

function titleBlock(d: ExportData) {
  return [
    new Paragraph({ text: d.title, heading: HeadingLevel.TITLE }),
    new Paragraph({ children: [new TextRun({ text: headerMeta(d), color: "666666" })] }),
  ];
}

function actionBullet(a: ExportMinutes["actionItems"][number]) {
  const meta = actionMeta(a);
  return bullet(`${a.done ? "☑" : "☐"} ${a.task}${meta ? ` — ${meta}` : ""}`, a.needsConfirmation);
}

function minutesBlock(d: ExportData) {
  const m = d.minutes;
  if (!m) return [];
  return [
    h("Ringkasan"),
    ...m.summary.split(/\n+/).filter(Boolean).map(p),
    ...section("Peserta (perkiraan)", participantLines(d).map((x) => bullet(x))),
    ...section("Pembahasan", m.topics.flatMap((t) => [h(t.title, HeadingLevel.HEADING_3), ...t.points.map((x) => bullet(x))])),
    ...section("Keputusan", m.decisions.map((x) => bullet(x.text, x.needsConfirmation))),
    ...section("Action item", m.actionItems.map(actionBullet)),
    ...section("Pertanyaan terbuka", m.openQuestions.map((x) => bullet(x))),
  ];
}

/** Teks rapi bila ada; selain itu transkrip ber-timestamp. */
function textBlock(d: ExportData) {
  if (d.tidy) return section("Teks rapi", blocks(d.tidy));
  if (d.segments.length) return section("Transkrip", transcriptText(d).split("\n").map(p));
  return [];
}

function translationBlock(t: ExportData["translation"]) {
  if (!t) return [];
  return section(`Terjemahan${t.lang ? ` (${t.lang})` : ""}`, blocks(t.content));
}

export async function toDocx(data: ExportData): Promise<Buffer> {
  const d = xmlSafe(data);
  const doc = new Document({
    title: d.title,
    styles: { default: { document: { run: { font: "Calibri", size: 22 } } } },
    sections: [{ children: [...titleBlock(d), ...minutesBlock(d), ...textBlock(d), ...translationBlock(d.translation)] }],
  });
  return Packer.toBuffer(doc);
}
