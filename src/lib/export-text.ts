// Penyusun teks ekspor (murni, dipakai server & klien).
import { fmtTime } from "./transcript.ts";

export type ExportSegment = {
  startSec: number;
  endSec: number;
  text: string;
  flag: "ok" | "unclear" | "inaudible";
  speakerLabel: string | null;
};
export type ExportMinutes = {
  summary: string;
  topics: { title: string; points: string[] }[];
  decisions: { text: string; needsConfirmation: boolean }[];
  actionItems: { task: string; pic: string | null; due: string | null; done: boolean; needsConfirmation: boolean }[];
  openQuestions: string[];
};
export type ExportData = {
  title: string;
  createdAt: string;
  durationSec: number | null;
  segments: ExportSegment[];
  participants: { speakerLabel: string | null; name: string | null; role: string | null }[];
  minutes: ExportMinutes | null;
  tidy: string | null;
  translation: { lang: string | null; content: string } | null;
};

export const CONFIRM = "(perlu konfirmasi)";

export function namesOf(people: ExportData["participants"]) {
  const names: Record<string, string> = {};
  for (const p of people) if (p.speakerLabel && p.name) names[p.speakerLabel] = p.name;
  return names;
}

export function segmentLine(s: ExportSegment, names: Record<string, string>, long = true) {
  const who = s.speakerLabel ? `${names[s.speakerLabel] ?? s.speakerLabel}: ` : "";
  if (s.flag === "inaudible") return `[${fmtTime(s.startSec, long)}] [tidak terdengar]`;
  return `[${fmtTime(s.startSec, long)}] ${who}${s.text.trim()}${s.flag === "unclear" ? " [kurang jelas]" : ""}`;
}

export function transcriptText(d: Pick<ExportData, "segments" | "participants">) {
  const names = namesOf(d.participants);
  return d.segments.map((s) => segmentLine(s, names)).join("\n");
}

function headerMeta(d: ExportData) {
  const date = new Intl.DateTimeFormat("id-ID", { dateStyle: "long", timeStyle: "short", timeZone: "Asia/Jakarta" }).format(
    new Date(d.createdAt),
  );
  return [date, d.durationSec ? `Durasi ${fmtTime(d.durationSec)}` : null].filter(Boolean).join(" · ");
}

export function participantLines(d: Pick<ExportData, "participants">) {
  return d.participants
    .filter((p) => p.name || p.role)
    .map((p) => `${p.name ?? p.speakerLabel ?? "?"}${p.role ? ` — ${p.role}` : ""}`);
}

/** Notulen sebagai Markdown (tanpa judul). */
export function minutesMarkdown(m: ExportMinutes, people: string[] = []) {
  const out: string[] = ["## Ringkasan", "", m.summary.trim(), ""];
  if (people.length) out.push("## Peserta (perkiraan)", "", ...people.map((p) => `- ${p}`), "");
  if (m.topics.length) {
    out.push("## Pembahasan", "");
    for (const t of m.topics) out.push(`### ${t.title}`, "", ...t.points.map((p) => `- ${p}`), "");
  }
  if (m.decisions.length) {
    out.push("## Keputusan", "", ...m.decisions.map((x) => `- ${x.text}${x.needsConfirmation ? ` ${CONFIRM}` : ""}`), "");
  }
  if (m.actionItems.length) {
    out.push("## Action item", "");
    for (const a of m.actionItems) {
      const meta = [a.pic && `PIC: ${a.pic}`, a.due && `Tenggat: ${a.due}`].filter(Boolean).join(" · ");
      out.push(`- [${a.done ? "x" : " "}] ${a.task}${meta ? ` — ${meta}` : ""}${a.needsConfirmation ? ` ${CONFIRM}` : ""}`);
    }
    out.push("");
  }
  if (m.openQuestions.length) out.push("## Pertanyaan terbuka", "", ...m.openQuestions.map((q) => `- ${q}`), "");
  return out.join("\n").trim();
}

export function toMarkdown(d: ExportData) {
  const out = [`# ${d.title}`, "", `_${headerMeta(d)}_`, ""];
  if (d.minutes) out.push(minutesMarkdown(d.minutes, participantLines(d)), "");
  if (d.tidy) out.push("## Teks rapi", "", d.tidy.trim(), "");
  else if (d.segments.length) out.push("## Transkrip", "", ...transcriptText(d).split("\n").map((l) => `${l}  `), "");
  if (d.translation) out.push(`## Terjemahan${d.translation.lang ? ` (${d.translation.lang})` : ""}`, "", d.translation.content.trim(), "");
  return out.join("\n").trim() + "\n";
}

export function toText(d: ExportData) {
  return `${d.title}\n${headerMeta(d)}\n\n${transcriptText(d)}\n`;
}

const srtTime = (sec: number) => {
  const ms = Math.max(0, Math.round(sec * 1000));
  const p = (n: number, w = 2) => String(n).padStart(w, "0");
  return `${p(Math.floor(ms / 3_600_000))}:${p(Math.floor(ms / 60_000) % 60)}:${p(Math.floor(ms / 1000) % 60)},${p(ms % 1000, 3)}`;
};

export function toSrt(d: Pick<ExportData, "segments" | "participants">) {
  const names = namesOf(d.participants);
  return d.segments
    .map((s, i) => {
      const who = s.speakerLabel && s.flag !== "inaudible" ? `${names[s.speakerLabel] ?? s.speakerLabel}: ` : "";
      const text = s.flag === "inaudible" ? "[tidak terdengar]" : `${who}${s.text.trim()}${s.flag === "unclear" ? " [kurang jelas]" : ""}`;
      return `${i + 1}\n${srtTime(s.startSec)} --> ${srtTime(Math.max(s.endSec, s.startSec + 0.5))}\n${text}\n`;
    })
    .join("\n");
}

/** Nama berkas aman dari judul. */
export function fileBase(title: string) {
  return (
    title
      .normalize("NFKD")
      .replace(/[^\w\s-]/g, "")
      .trim()
      .replace(/\s+/g, "-")
      .slice(0, 60) || "rapat"
  );
}
