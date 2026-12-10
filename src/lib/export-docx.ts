import "server-only";
import { Document, HeadingLevel, Packer, Paragraph, TextRun } from "docx";
import { CONFIRM, type ExportData, participantLines, transcriptText } from "@/lib/export-text";
import { fmtTime } from "@/lib/transcript";

const h = (text: string, heading: (typeof HeadingLevel)[keyof typeof HeadingLevel] = HeadingLevel.HEADING_2) =>
  new Paragraph({ text, heading, spacing: { before: 240, after: 120 } });
const p = (text: string) => new Paragraph({ children: [new TextRun(text)], spacing: { after: 120 } });
const bullet = (text: string, flag?: boolean) =>
  new Paragraph({
    bullet: { level: 0 },
    children: [new TextRun(text), ...(flag ? [new TextRun({ text: ` ${CONFIRM}`, italics: true, color: "C0392B" })] : [])],
  });

export async function toDocx(d: ExportData): Promise<Buffer> {
  const body: Paragraph[] = [
    new Paragraph({ text: d.title, heading: HeadingLevel.TITLE }),
    new Paragraph({
      children: [
        new TextRun({
          text: [
            new Intl.DateTimeFormat("id-ID", { dateStyle: "long", timeStyle: "short", timeZone: "Asia/Jakarta" }).format(new Date(d.createdAt)),
            d.durationSec ? `Durasi ${fmtTime(d.durationSec)}` : null,
          ]
            .filter(Boolean)
            .join(" · "),
          color: "666666",
        }),
      ],
    }),
  ];

  const m = d.minutes;
  if (m) {
    body.push(h("Ringkasan"), ...m.summary.split(/\n+/).filter(Boolean).map(p));
    const people = participantLines(d);
    if (people.length) body.push(h("Peserta (perkiraan)"), ...people.map((x) => bullet(x)));
    if (m.topics.length) {
      body.push(h("Pembahasan"));
      for (const t of m.topics) body.push(h(t.title, HeadingLevel.HEADING_3), ...t.points.map((x) => bullet(x)));
    }
    if (m.decisions.length) body.push(h("Keputusan"), ...m.decisions.map((x) => bullet(x.text, x.needsConfirmation)));
    if (m.actionItems.length) {
      body.push(h("Action item"));
      for (const a of m.actionItems) {
        const meta = [a.pic && `PIC: ${a.pic}`, a.due && `Tenggat: ${a.due}`].filter(Boolean).join(" · ");
        body.push(bullet(`${a.done ? "☑" : "☐"} ${a.task}${meta ? ` — ${meta}` : ""}`, a.needsConfirmation));
      }
    }
    if (m.openQuestions.length) body.push(h("Pertanyaan terbuka"), ...m.openQuestions.map((x) => bullet(x)));
  }

  if (d.tidy) body.push(h("Teks rapi"), ...d.tidy.split(/\n\s*\n/).map((x) => p(x.trim())));
  else if (d.segments.length) body.push(h("Transkrip"), ...transcriptText(d).split("\n").map(p));

  if (d.translation) {
    body.push(h(`Terjemahan${d.translation.lang ? ` (${d.translation.lang})` : ""}`), ...d.translation.content.split(/\n\s*\n/).map((x) => p(x.trim())));
  }

  const doc = new Document({
    title: d.title,
    styles: { default: { document: { run: { font: "Calibri", size: 22 } } } },
    sections: [{ children: body }],
  });
  return Packer.toBuffer(doc);
}
