"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { checkPassword } from "@/features/auth/lib/password";
import { safeNext } from "@/features/auth/lib/safe-next";
import { SESSION_COOKIE, SESSION_DAYS, createSessionToken } from "@/features/auth/lib/session-token";

async function startSession() {
  (await cookies()).set(SESSION_COOKIE, await createSessionToken(), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_DAYS * 86_400,
  });
}

export async function login(_prev: string | null, form: FormData): Promise<string | null> {
  if (!process.env.APP_PASSWORD || !process.env.SESSION_SECRET) {
    return "APP_PASSWORD / SESSION_SECRET belum diatur di environment.";
  }
  if (!(await checkPassword(String(form.get("password") ?? "")))) {
    await new Promise((r) => setTimeout(r, 800)); // perlambat tebakan
    return "Password salah.";
  }
  await startSession();
  redirect(safeNext(String(form.get("next") ?? "/")));
}

export async function logout() {
  (await cookies()).delete(SESSION_COOKIE);
  redirect("/login");
}
