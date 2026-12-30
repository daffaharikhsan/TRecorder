import "server-only";
import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { meetings, type StepState } from "@/db/schema";
import { RateLimited } from "@/features/processing/ai/rate-limit";
import { condenseContext } from "@/features/processing/prompts/condense-context";
import { loggable } from "@/shared/lib/error-message";
import { BRIEF_MIN_CHARS } from "@/features/processing/text/safe-brief";

/** null = ringkasan gagal/tidak aman, konteks asli tetap dipakai. */
async function tryCondense(context: string) {
  try {
    return await condenseContext(context);
  } catch (e) {
    if (e instanceof RateLimited) throw e;
    console.error("[ringkas konteks]", loggable(e));
    return null;
  }
}

/**
 * Konteks panjang diringkas sekali lalu disimpan, agar tidak menghabiskan kuota di tiap bagian.
 * Hanya dibuat sebelum bagian pertama sebuah langkah: pembagian bagian bergantung pada panjang
 * konteks, jadi tidak boleh berubah di tengah langkah.
 */
export async function ensureBrief(meeting: typeof meetings.$inferSelect, state: StepState | null) {
  const { context, options } = meeting;
  if ((state?.i ?? 0) > 0) return;
  if (!context || context.length < BRIEF_MIN_CHARS) return;
  if (options.contextBrief?.source === context) return;

  // text kosong = "sudah dicoba, pakai konteks asli".
  const contextBrief = { source: context, text: (await tryCondense(context)) ?? "" };
  await db
    .update(meetings)
    .set({ options: sql`${meetings.options} || ${JSON.stringify({ contextBrief })}::jsonb` })
    .where(eq(meetings.id, meeting.id));
  meeting.options = { ...options, contextBrief };
}
