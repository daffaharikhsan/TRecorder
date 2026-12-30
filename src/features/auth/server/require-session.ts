import "server-only";
import { cookies } from "next/headers";
import { SESSION_COOKIE, verifySessionToken } from "@/features/auth/lib/session-token";

export class UnauthorizedError extends Error {
  constructor() {
    super("Sesi tidak valid, silakan masuk lagi");
  }
}

/** Dipanggil di setiap server action & route handler (lapisan kedua setelah proxy). */
export async function requireSession() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!(await verifySessionToken(token))) throw new UnauthorizedError();
}
