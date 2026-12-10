"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SESSION_COOKIE, SESSION_DAYS, checkPassword, createSessionToken } from "@/lib/auth";

export async function login(_prev: string | null, form: FormData): Promise<string | null> {
  if (!process.env.APP_PASSWORD || !process.env.SESSION_SECRET) {
    return "APP_PASSWORD / SESSION_SECRET belum diatur di environment.";
  }
  if (!(await checkPassword(String(form.get("password") ?? "")))) {
    await new Promise((r) => setTimeout(r, 800)); // perlambat tebakan
    return "Password salah.";
  }
  (await cookies()).set(SESSION_COOKIE, await createSessionToken(), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_DAYS * 86_400,
  });
  redirect(safeNext(String(form.get("next") ?? "/")));
}

/** Hanya izinkan path di situs ini ("/\evil.com" dibaca browser sebagai "//evil.com"). */
function safeNext(next: string) {
  try {
    const base = "http://x.local";
    const url = new URL(next, base);
    return url.origin === base && next.startsWith("/") ? url.pathname + url.search : "/";
  } catch {
    return "/";
  }
}

export async function logout() {
  (await cookies()).delete(SESSION_COOKIE);
  redirect("/login");
}
