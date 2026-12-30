import { test } from "node:test";
import assert from "node:assert/strict";
import { batchLines } from "../src/features/processing/text/batch-lines.ts";
import { notesWordBudget } from "../src/features/processing/text/notes-word-budget.ts";
import { paragraphs } from "../src/features/processing/text/paragraphs.ts";
import { safeBrief } from "../src/features/processing/text/safe-brief.ts";
import { textCost } from "../src/features/processing/text/text-cost.ts";
import { transcriptLines } from "../src/features/processing/text/transcript-lines.ts";

test("batchLines menjaga batas karakter tanpa memecah baris", () => {
  const b = batchLines(["aaaa", "bbbb", "cccc", "dd"], 10);
  assert.deepEqual(b, [["aaaa", "bbbb"], ["cccc", "dd"]]);
  assert.deepEqual(batchLines(["x".repeat(50)], 10), [["x".repeat(50)]]); // baris panjang tetap jadi satu batch
  assert.deepEqual(batchLines([], 10), []);
});

test("transcriptLines memakai nama, penanda, dan timestamp", () => {
  const lines = transcriptLines(
    [
      { id: 1, startSec: 62, text: "Halo semua", flag: "ok", speakerLabel: "P1" },
      { id: 2, startSec: 65, text: "", flag: "inaudible", speakerLabel: null },
      { id: 3, startSec: 70, text: "seal-nya", flag: "unclear", speakerLabel: "P2" },
      { id: 4, startSec: 75, text: "oke", flag: "ok", speakerLabel: null },
    ],
    { P1: "Andi" },
  );
  assert.deepEqual(lines, [
    "[00:01:02] Andi: Halo semua",
    "[00:01:05] [tidak terdengar]",
    "[00:01:10] P2: seal-nya [kurang jelas]",
    "[00:01:15] oke",
  ]);
});

test("paragraphs & notesWordBudget", () => {
  assert.deepEqual(paragraphs("a\n\n b \n\n\n c"), ["a", "b", "c"]);
  assert.equal(notesWordBudget(1), 200);
  assert.equal(notesWordBudget(13), 100);
  assert.equal(notesWordBudget(100), 60);
});

test("aksara CJK dihitung lebih berat saat membagi batch", () => {
  assert.equal(textCost("ab我們"), 2 + 2 * 3);
  assert.equal(batchLines(["我們開會討論", "我們開會討論"], 30).length, 2);
  assert.equal(batchLines(["abcdefghijk", "abcdefghijk"], 30).length, 1);
});

test("safeBrief tidak pernah menghilangkan nama, istilah, angka, atau aksara Mandarin", () => {
  const original = `Rapat dengan Budi Santoso (Manajer Produksi) dan pak andi dari PT Maju-Jaya. ${"kita akan membahas banyak hal seperti biasa. ".repeat(20)}Target OEE 85% untuk Line-2, mulai 12/01. Istilah: 良率 = yield. Hubungi Chen Wei.`;
  const brief = safeBrief(original, "Budi Santoso (Manajer Produksi) membahas target OEE.");
  assert.ok(brief);
  for (const t of ["Budi", "Santoso", "andi", "PT", "Maju-Jaya", "OEE", "85%", "Line-2", "12/01", "良率", "Chen", "Wei"]) {
    assert.ok(brief.includes(t), `hilang: ${t}`);
  }
  assert.ok(brief.includes("良率 = yield"), "padanan istilah terpisah");
  assert.ok(brief.length < original.length * 0.7);
});

test("safeBrief kembali ke konteks asli bila tidak aman atau tidak hemat", () => {
  assert.equal(safeBrief("peserta budi, andi, sari. ".repeat(50), "Peserta rapat."), null); // tanpa huruf besar
  const names = Array.from({ length: 80 }, (_, i) => `Nama${i}`).join(", ");
  assert.equal(safeBrief(names, "Daftar peserta."), null); // hampir semuanya nama
  assert.equal(safeBrief("Budi hadir. ".repeat(100), ""), null);
});
