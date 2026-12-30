// Sesi satu pengguna: cookie berisi "<kedaluwarsa>.<hmac>" yang ditandatangani SESSION_SECRET.
import { hmac, safeEqual } from "./crypto";

export const SESSION_COOKIE = "trec_session";
export const SESSION_DAYS = 30;

export async function createSessionToken() {
  const exp = Date.now() + SESSION_DAYS * 86_400_000;
  return `${exp}.${await hmac(String(exp))}`;
}

export async function verifySessionToken(token: string | undefined) {
  if (!token) return false;
  const [exp, sig] = token.split(".");
  if (!exp || !sig || Number(exp) < Date.now()) return false;
  try {
    return safeEqual(sig, await hmac(exp));
  } catch {
    return false;
  }
}
