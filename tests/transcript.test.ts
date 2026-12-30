import { test } from "node:test";
import assert from "node:assert/strict";
import { parseLastTime, parseSilences } from "../src/features/new-meeting/audio/ffmpeg-log.ts";
import { clipRanges, planChunks, speechRegions } from "../src/features/new-meeting/audio/plan.ts";
import { findInaudible } from "../src/features/processing/transcription/find-inaudible.ts";
import { flagFor } from "../src/features/processing/transcription/segment-flag.ts";
import { turboAcceptable } from "../src/features/processing/transcription/turbo-acceptable.ts";
import { buildWhisperPrompt } from "../src/features/processing/transcription/whisper-prompt.ts";
import { fmtTime } from "../src/shared/lib/format-time.ts";

test("parseSilences membaca log silencedetect", () => {
  const log = `[silencedetect @ 0x1] silence_start: -0.002
[silencedetect @ 0x1] silence_end: 1.5 | silence_duration: 1.5
size= 10kB time=00:00:30.00
[silencedetect @ 0x1] silence_start: 10.2
[silencedetect @ 0x1] silence_end: 11.0 | silence_duration: 0.8`;
  assert.deepEqual(parseSilences(log), [[0, 1.5], [10.2, 11]]);
  assert.equal(parseLastTime(log + "\nsize= 20kB time=01:02:03.50"), 3723.5);
});

test("speechRegions = kebalikan hening", () => {
  assert.deepEqual(speechRegions([[0, 1.5], [10.2, 11]], 20), [[1.5, 10.2], [11, 20]]);
  assert.deepEqual(speechRegions([], 5), [[0, 5]]);
});

test("planChunks memotong di jeda hening sebelum batas", () => {
  assert.deepEqual(planChunks(100, [], 120), [[0, 100]]);
  const chunks = planChunks(250, [[95, 97], [190, 192]], 100, 20);
  assert.deepEqual(chunks, [[0, 96], [96, 191], [191, 250]]);
  // tanpa jeda di jendela pencarian → potong tepat di batas
  assert.deepEqual(planChunks(250, [], 100, 20), [[0, 100], [100, 200], [200, 250]]);
});

test("clipRanges menggeser ke waktu relatif potongan", () => {
  assert.deepEqual(clipRanges([[5, 15], [20, 30]], 10, 25), [[0, 5], [10, 15]]);
});

test("flagFor menandai segmen ragu", () => {
  assert.equal(flagFor({ start: 0, end: 1, text: "a", avg_logprob: -0.3, compression_ratio: 1.2, no_speech_prob: 0.01 }), "ok");
  assert.equal(flagFor({ start: 0, end: 1, text: "a", avg_logprob: -1.3 }), "unclear");
  assert.equal(flagFor({ start: 0, end: 1, text: "a a a a", compression_ratio: 3 }), "unclear");
  assert.equal(flagFor({ start: 0, end: 1, text: "a", avg_logprob: -0.6, no_speech_prob: 0.8 }), "unclear");
});

test("findInaudible menemukan ucapan tanpa teks", () => {
  const speech: [number, number][] = [[0, 30]];
  const covered: [number, number][] = [[0, 10], [16, 30]];
  assert.deepEqual(findInaudible(speech, covered), [[10.4, 15.6]]);
  // celah pendek diabaikan
  assert.deepEqual(findInaudible(speech, [[0, 10], [12, 30]]), []);
  // bagian hening tidak dihitung
  assert.deepEqual(findInaudible([[0, 5], [20, 30]], [[0, 5], [20, 30]]), []);
});

test("buildWhisperPrompt & fmtTime", () => {
  assert.equal(buildWhisperPrompt([], null), undefined);
  assert.equal(buildWhisperPrompt(["SOP", "line 2"], "kalimat terakhir"), "SOP, line 2. kalimat terakhir");
  assert.equal(fmtTime(3725.9), "01:02:05");
  assert.equal(fmtTime(65, false), "01:05");
});

test("prompt Whisper membatasi ekor teks Mandarin", async () => {
  const { buildWhisperPrompt } = await import("../src/features/processing/transcription/whisper-prompt.ts");
  const { textCost } = await import("../src/features/processing/text/text-cost.ts");
  const prompt = buildWhisperPrompt([], "我們開會討論預算".repeat(80))!;
  assert.ok(textCost(prompt) <= 400, `cost ${textCost(prompt)}`);
  assert.equal(buildWhisperPrompt(["Andi"], "rapat ".repeat(100))!.length <= 406, true);
});

test("turboAcceptable hanya menerima hasil turbo yang meyakinkan", () => {
  const seg = (start: number, end: number, text = "rapat hari ini", avg_logprob = -0.2) => ({ start, end, text, avg_logprob });
  assert.equal(turboAcceptable([seg(0, 50), seg(50, 100)], [[0, 100]]), true);
  // sebagian kecil ragu masih boleh, lebih dari 5% ditolak
  assert.equal(turboAcceptable([seg(0, 96), seg(96, 100, "eh", -0.8)], [[0, 100]]), true);
  assert.equal(turboAcceptable([seg(0, 90), seg(90, 100, "eh", -0.8)], [[0, 100]]), false);
  // ada ucapan yang terlewat
  assert.equal(turboAcceptable([seg(0, 90)], [[0, 100]]), false);
  // Mandarin, tanpa skor, atau kosong → large-v3
  assert.equal(turboAcceptable([seg(0, 99), seg(99, 100, "預算")], [[0, 100]]), false);
  assert.equal(turboAcceptable([{ start: 0, end: 100, text: "a" }], [[0, 100]]), false);
  assert.equal(turboAcceptable([], [[0, 100]]), false);
});
