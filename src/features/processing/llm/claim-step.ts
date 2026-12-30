import "server-only";
import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { processingSteps, type StepState } from "@/db/schema";
import type { LlmStep } from "@/features/processing/steps/llm-steps";

export type StepClaim = {
  /** Progres terakhir yang tersimpan sebelum klaim ini. */
  prev: StepState | null;
  /** Lepas klaim sambil menyimpan hasil; diabaikan bila klaim sudah diambil alih yang lain. */
  release: (values: Partial<typeof processingSteps.$inferInsert>) => Promise<unknown>;
};

/**
 * Klaim atomik: hanya satu proses yang mengerjakan bagian ini. Klaim dianggap basi setelah
 * 6 menit (> batas durasi fungsi 5 menit). Bila klaim lama belum dilepas, percobaan
 * sebelumnya mati di tengah jalan (mis. waktu habis) → hitung sebagai satu kegagalan.
 */
export async function claimStep(meetingId: string, step: LlmStep): Promise<StepClaim | null> {
  const { rows } = await db.execute<{ state: StepState | null; token: string }>(sql`
    UPDATE processing_step
    SET claimed_at = now(), status = 'running', started_at = coalesce(started_at, now()),
        state = CASE WHEN claimed_at IS NOT NULL
          THEN jsonb_set(coalesce(state, '{"i":0,"n":0}'::jsonb), '{attempts}', to_jsonb(coalesce((state->>'attempts')::int, 0) + 1))
          ELSE state END
    WHERE meeting_id = ${meetingId} AND step = ${step} AND status IN ('pending', 'running')
      AND (claimed_at IS NULL OR claimed_at < now() - interval '6 minutes')
    RETURNING state, claimed_at::text AS token`);
  if (!rows.length) return null;
  const { state, token } = rows[0];
  const owned = and(
    eq(processingSteps.meetingId, meetingId),
    eq(processingSteps.step, step),
    sql`${processingSteps.claimedAt}::text = ${token}`,
  );
  return {
    prev: state,
    release: (values) => db.update(processingSteps).set({ ...values, claimedAt: null }).where(owned),
  };
}
