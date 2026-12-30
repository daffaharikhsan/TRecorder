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
