import { safeEqual, sha256 } from "./crypto";

export async function checkPassword(input: string) {
  const expected = process.env.APP_PASSWORD;
  if (!expected) return false;
  // Bandingkan hash agar panjang input tidak bocor lewat waktu.
  const [a, b] = await Promise.all([sha256(input), sha256(expected)]);
  return safeEqual(a, b);
}
