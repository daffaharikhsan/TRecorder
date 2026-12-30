import "server-only";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { processingSteps } from "@/db/schema";
import { LLM_STEPS, type LlmStep } from "@/features/processing/steps/llm-steps";

const RESET = { detail: null, state: null, claimedAt: null, startedAt: null, finishedAt: null };

/** Query penjadwalan langkah LLM yang dipilih (status pending, progres dikosongkan); null bila tidak ada. */
export function queueLlmSteps(meetingId: string, which: Record<LlmStep, boolean>) {
  const rows = LLM_STEPS.filter((s) => which[s]).map((step) => ({ meetingId, step, status: "pending" as const, ...RESET }));
  if (!rows.length) return null;
  return db
    .insert(processingSteps)
    .values(rows)
    .onConflictDoUpdate({
      target: [processingSteps.meetingId, processingSteps.step],
      set: { status: sql`excluded.status`, ...RESET },
    });
}
