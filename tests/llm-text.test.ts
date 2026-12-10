import { test } from "node:test";
import assert from "node:assert/strict";
import { batchLines, notesWordBudget, paragraphs, textCost, transcriptLines } from "../src/lib/llm-text.ts";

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
