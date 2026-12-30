import assert from "node:assert/strict";
import { test } from "node:test";
import { fileBase } from "../src/features/exports/lib/file-base.ts";
import { toMarkdown } from "../src/features/exports/lib/to-markdown.ts";
import { toSrt } from "../src/features/exports/lib/to-srt.ts";
import { xmlSafe } from "../src/features/exports/lib/xml-safe.ts";
import { parseLastTime, parseSilences } from "../src/features/new-meeting/audio/ffmpeg-log.ts";
import { clipRanges, planChunks, speechRegions } from "../src/features/new-meeting/audio/plan.ts";
import { batchLines } from "../src/features/processing/text/batch-lines.ts";
import { keyTerms } from "../src/features/processing/text/key-terms.ts";
import { safeBrief } from "../src/features/processing/text/safe-brief.ts";
import { textCost } from "../src/features/processing/text/text-cost.ts";
import { findInaudible } from "../src/features/processing/transcription/find-inaudible.ts";
import { buildWhisperPrompt } from "../src/features/processing/transcription/whisper-prompt.ts";
import { cleanText } from "../src/shared/lib/clean-text.ts";
import { createRandom, repeat } from "./helpers/random.ts";

const RUNS = 5000;
const total = (ranges: [number, number][]) => ranges.reduce((n, [a, b]) => n + b - a, 0);

test("potongan audio: menutup seluruh durasi, ≤30 menit, tanpa celah, ucapan tidak hilang", () => {
  repeat(RUNS, (r) => {
    const duration = 1 + r.next() * 20_000;
    const silences = r.ranges(40, duration);
    const plan = planChunks(duration, silences);
    assert.equal(plan[0][0], 0);
    assert.equal(plan.at(-1)![1], duration);
    plan.forEach(([start, end], i) => {
      assert.ok(end > start && end - start <= 1800.001);
      if (i) assert.equal(start, plan[i - 1][1]);
    });
    const speech = speechRegions(silences, duration);
    const clipped = plan.flatMap(([a, b]) => clipRanges(speech, a, b));
    assert.ok(Math.abs(total(clipped) - total(speech)) <= 0.1 * plan.length + 1e-6);
  });
});

test("log ffmpeg rusak tidak membuat galat", () => {
  repeat(RUNS, (r) => {
    const log = r.list(20, () => r.pick(["silence_start: ", "silence_end: ", "time=", ""]) + r.pick(["1.5", "-3", "abc", "01:02:03.5", ""])).join("\n");
    assert.ok(parseSilences(log).every((range) => range.length === 2));
    parseLastTime(log);
  });
});

test("[tidak terdengar]: hanya di dalam ucapan dan tidak menimpa teks", () => {
  repeat(RUNS, (r) => {
    const speech = speechRegions(r.ranges(9, 900), 900);
    const covered = r.ranges(20, 900);
    for (const [a, b] of findInaudible(speech, covered)) {
      assert.ok(b - a >= 2.5);
      assert.ok(speech.some(([x, y]) => a >= x && b <= y));
      assert.ok(!covered.some(([x, y]) => Math.min(b, y) - Math.max(a, x) > 1e-9));
    }
  });
});

test("pembagian teks: tidak ada baris hilang atau melebihi batas", () => {
  repeat(RUNS, (r) => {
    const lines = r.list(40, () => r.text(12));
    const max = r.int(50, 900);
    const batches = batchLines(lines, max);
    assert.deepEqual(batches.flat(), lines);
    assert.ok(batches.every((b) => b.length === 1 || b.reduce((n, l) => n + textCost(l) + 1, 0) <= max));
  });
});

test("ringkasan konteks: semua nama dan istilah tetap ada", () => {
  repeat(RUNS, (r) => {
    const original = `${r.text(60)} Rapat `;
    const brief = safeBrief(original, r.text(20));
    if (brief === null) return;
    assert.ok(brief.length <= original.length * 0.7);
    for (const term of keyTerms(original)) assert.ok(brief.toLowerCase().includes(term.toLowerCase()), term);
  });
});

test("prompt Whisper tidak pernah melebihi batas", () => {
  repeat(RUNS, (r) => assert.ok((buildWhisperPrompt(r.list(50, () => r.text(3)), r.text(90)) ?? "").length <= 802));
});

test("isian: panjang dibatasi, tanpa NUL atau emoji terpotong", () => {
  repeat(RUNS, (r) => {
    const max = r.int(1, 60);
    const out = cleanText(r.text(30), max);
    assert.ok(out.length <= max && !out.includes("\0"));
    assert.doesNotThrow(() => encodeURIComponent(out)); // melempar bila ada surrogate tunggal
  });
});

test("ekspor: format waktu SRT sah, tanpa undefined, nama berkas & XML aman", () => {
  const segment = (r: ReturnType<typeof createRandom>) => ({
    startSec: r.next() * 9000,
    endSec: r.next() * 9000,
    text: r.text(9),
    flag: r.pick(["ok", "unclear", "inaudible"] as const),
    speakerLabel: r.pick([null, "P1", "P2"]),
  });
  repeat(RUNS, (r) => {
    const data = {
      title: r.text(6),
      createdAt: "2026-12-30T07:00:00.000Z",
      durationSec: r.pick([null, 0, 5400]),
      segments: r.list(5, () => segment(r)).map((s, id) => ({ id, ...s })),
      participants: r.list(2, () => ({ speakerLabel: r.pick([null, "P1"]), name: r.pick([null, r.text(3)]), role: null })),
      minutes: null,
      tidy: null,
      translation: null,
    };
    const srt = toSrt(data);
    assert.ok((srt.match(/^\d\d:\d\d:\d\d,\d{3} --> \d\d:\d\d:\d\d,\d{3}$/gm) ?? []).length >= data.segments.length);
    assert.doesNotMatch(srt + toMarkdown(data), /undefined|\[object/);
    assert.match(fileBase(data.title), /^[\w-]+$/);
    assert.doesNotMatch(xmlSafe(data).title, /[\0-\x08\x0b\x0c\x0e-\x1f]/);
  });
});
