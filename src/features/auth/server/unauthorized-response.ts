import "server-only";
import { UnauthorizedError } from "@/features/auth/server/require-session";
import { jsonError } from "@/shared/lib/json-error";

/** Respons 401 bila `e` berarti sesi tidak valid; null untuk kesalahan lain. */
export const unauthorizedResponse = (e: unknown) => (e instanceof UnauthorizedError ? jsonError(e.message, 401) : null);
