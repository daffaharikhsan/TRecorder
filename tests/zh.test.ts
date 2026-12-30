import { test } from "node:test";
import assert from "node:assert/strict";
import { toTaiwan } from "../src/features/processing/text/to-taiwan.ts";

test("Mandarin Sederhana → Tradisional Taiwan, teks Latin utuh", () => {
  assert.equal(toTaiwan("我们讨论软件和视频, Andi bilang OK"), "我們討論軟體和影片, Andi bilang OK");
  assert.equal(toTaiwan("Rapat hari ini"), "Rapat hari ini");
});
