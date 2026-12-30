import "server-only";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { meetings, processingSteps } from "@/db/schema";
import { RateLimited } from "@/features/processing/ai/rate-limit";
import { claimStep, type StepClaim } from "@/features/processing/llm/claim-step";
import { ensureBrief } from "@/features/processing/llm/ensure-brief";
import { minutesStep } from "@/features/processing/llm/minutes-step";
import { speakersStep } from "@/features/processing/llm/speakers-step";
import { loadStepContext } from "@/features/processing/llm/step-context";
import type { StepHandler } from "@/features/processing/llm/step-outcome";
import { tidyStep } from "@/features/processing/llm/tidy-step";
import { translateStep } from "@/features/processing/llm/translate-step";
import { MAX_ATTEMPTS } from "@/features/processing/pipeline/limits";
import { waitDetail, type StepResult } from "@/features/processing/pipeline/step-result";
import { LLM_STEPS, type LlmStep } from "@/features/processing/steps/llm-steps";
import { errMsg, loggable } from "@/shared/lib/error-message";

type Meeting = typeof meetings.$inferSelect;

const HANDLERS: Record<LlmStep, StepHandler> = {
  speakers: speakersStep,
  tidy: tidyStep,
  minutes: minutesStep,
  translate: translateStep,
};

/** Langkah LLM pertama (menurut urutan LLM_STEPS) yang belum selesai. */
async function nextStep(meetingId: string): Promise<LlmStep | undefined> {
  const steps = await db
    .select({ step: processingSteps.step, status: processingSteps.status })
    .from(processingSteps)
    .where(and(eq(processingSteps.meetingId, meetingId), inArray(processingSteps.step, [...LLM_STEPS])));
  const open = steps.filter((s) => s.status === "pending" || s.status === "running").map((s) => s.step);
  return LLM_STEPS.find((k) => open.includes(k));
}

async function runPart(meeting: Meeting, step: LlmStep, claim: StepClaim): Promise<StepResult> {
  await ensureBrief(meeting, claim.prev);
  const out = await HANDLERS[step](await loadStepContext(meeting), claim.prev);
  await claim.release({
    state: out.state,
    detail: out.detail,
    status: out.finished ? "done" : "running",
    ...(out.finished && { finishedAt: new Date() }),
  });
  return { state: "working" };
}

/** Gagal: coba lagi s.d. 3×, lalu tandai error dan lanjut ke langkah berikutnya. */
async function recordFailure({ prev, release }: StepClaim, msg: string): Promise<StepResult> {
  const attempts = (prev?.attempts ?? 0) + 1;
  const state = { ...(prev ?? { i: 0, n: 0 }), attempts };
  const giveUp = attempts >= MAX_ATTEMPTS;
  await release(giveUp ? { state, status: "error", detail: msg, finishedAt: new Date() } : { state, detail: `Diulang: ${msg}` });
  return { state: "working", warning: msg };
}

/** Kerjakan satu bagian dari langkah LLM berikutnya; null bila semua langkah sudah selesai. */
export async function runLlmStep(meeting: Meeting): Promise<StepResult | null> {
  const step = await nextStep(meeting.id);
  if (!step) return null;
  const claim = await claimStep(meeting.id, step);
  if (!claim) return { state: "busy" };

  if (!process.env.GROQ_API_KEY) {
    await claim.release({ status: "error", detail: "GROQ_API_KEY belum diisi" });
    return { state: "working" };
  }
  if ((claim.prev?.attempts ?? 0) >= MAX_ATTEMPTS) {
    await claim.release({ status: "error", detail: "Gagal berulang kali (waktu habis)", finishedAt: new Date() });
    return { state: "working" };
  }

  try {
    return await runPart(meeting, step, claim);
  } catch (e) {
    if (e instanceof RateLimited) {
      await claim.release({ detail: waitDetail(e.waitSec) });
      return { state: "wait", waitSec: e.waitSec };
    }
    console.error(`[${step}]`, loggable(e));
    return recordFailure(claim, errMsg(e));
  }
}
