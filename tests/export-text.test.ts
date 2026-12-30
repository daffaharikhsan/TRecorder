import { test } from "node:test";
import assert from "node:assert/strict";
import { fileBase } from "../src/features/exports/lib/file-base.ts";
import { minutesMarkdown } from "../src/features/exports/lib/minutes-markdown.ts";
import { toSrt } from "../src/features/exports/lib/to-srt.ts";
import { transcriptText } from "../src/features/exports/lib/transcript-text.ts";

const segs = [
  { startSec: 1.2, endSec: 3.5, text: " Halo semua ", flag: "ok" as const, speakerLabel: "P1" },
  { startSec: 4, endSec: 9, text: "", flag: "inaudible" as const, speakerLabel: null },
  { startSec: 3725.5, endSec: 3727, text: "oke", flag: "unclear" as const, speakerLabel: "P2" },
];
const people = [{ speakerLabel: "P1", name: "Andi", role: "Ketua" }];

test("transkrip memakai nama & penanda", () => {
  assert.equal(
    transcriptText({ segments: segs, participants: people }),
    "[00:00:01] Andi: Halo semua\n[00:00:04] [tidak terdengar]\n[01:02:05] P2: oke [kurang jelas]",
  );
});

test("srt berformat benar", () => {
  const srt = toSrt({ segments: segs, participants: people });
  assert.match(srt, /^1\n00:00:01,200 --> 00:00:03,500\nAndi: Halo semua\n/);
  assert.match(srt, /3\n01:02:05,500 --> 01:02:07,000\nP2: oke \[kurang jelas\]/);
});

test("notulen markdown & nama berkas", () => {
  const md = minutesMarkdown({
    summary: "Ringkas.",
    topics: [],
    decisions: [{ text: "Rilis Senin", needsConfirmation: true }],
    actionItems: [{ task: "Siapkan demo", pic: "Budi", due: null, done: true, needsConfirmation: false }],
    openQuestions: [],
  });
  assert.match(md, /- Rilis Senin \(perlu konfirmasi\)/);
  assert.match(md, /- \[x\] Siapkan demo — PIC: Budi/);
  assert.equal(fileBase("Rapat: Q3 / Anggaran!"), "Rapat-Q3-Anggaran");
});
