import assert from "node:assert/strict";
import { test } from "node:test";
import { safeNext } from "../src/features/auth/lib/safe-next.ts";
import { xmlSafe } from "../src/features/exports/lib/xml-safe.ts";
import { isMeetingId } from "../src/features/meetings/lib/meeting-id.ts";
import { cleanText } from "../src/shared/lib/clean-text.ts";
import { errMsg } from "../src/shared/lib/error-message.ts";

/** Acak berbenih tetap, agar kegagalan bisa diulang. */
function rng(seed: number) {
  return () => (seed = (seed * 48271) % 2147483647) / 2147483647;
}

test("safeNext: ribuan path acak tidak pernah keluar dari situs", () => {
  const next = rng(1);
  const parts = ["/", "/", ".", "..", "\\", "//", "\t", "evil.com", "m", "?", "#", "@", ":", "%2f"];
  for (let i = 0; i < 20_000; i++) {
    const path = "/" + Array.from({ length: Math.floor(next() * 8) }, () => parts[Math.floor(next() * parts.length)]).join("");
    assert.equal(new URL(safeNext(path), "https://app.test/login").origin, "https://app.test", JSON.stringify(path));
  }
  assert.equal(safeNext("/.//evil.com"), "/evil.com");
  assert.equal(safeNext("/m/abc?x=1"), "/m/abc?x=1");
  assert.equal(safeNext("https://evil.com"), "/");
});

test("isMeetingId: hanya UUID utuh", () => {
  assert.ok(isMeetingId("a82555de-8047-4480-8d70-f1f78f5e3299"));
  assert.ok(!isMeetingId("-".repeat(36)));
  assert.ok(!isMeetingId("a".repeat(36)));
});

test("cleanText: tanpa NUL dan tanpa emoji terpotong", () => {
  assert.equal(cleanText(" a\0b ", 10), "ab");
  assert.equal(cleanText("ab😀", 3), "ab");
  assert.equal(cleanText("ab😀", 4), "ab😀");
});

test("xmlSafe: karakter kendali dibuang, baris baru dan emoji tetap", () => {
  assert.deepEqual(xmlSafe({ a: ["x\u000by\u0001\n😀"], n: 1 }), { a: ["xy\n😀"], n: 1 });
});

test("errMsg: isi rapat tidak ikut di pesan galat database", () => {
  const e = new Error("Failed query: insert\nparams: isi rapat", { cause: new Error("koneksi putus") });
  assert.equal(errMsg(e), "Gangguan database: koneksi putus");
  assert.equal(errMsg(new Error("biasa")), "biasa");
});
