import "server-only";
import { db } from "@/db";
import { processingSteps } from "@/db/schema";

type StepKey = (typeof processingSteps.$inferInsert)["step"];
type StepStatus = NonNullable<(typeof processingSteps.$inferInsert)["status"]>;

const isFinal = (status: StepStatus) => status === "done" || status === "error" || status === "skipped";

export async function setStep(meetingId: string, step: StepKey, status: StepStatus, detail?: string | null) {
  const now = new Date();
  const times = {
    startedAt: status === "running" ? now : undefined,
    finishedAt: isFinal(status) ? now : undefined,
  };
  await db
    .insert(processingSteps)
    .values({ meetingId, step, status, detail, ...times })
    .onConflictDoUpdate({
      target: [processingSteps.meetingId, processingSteps.step],
      set: { status, ...(detail !== undefined && { detail }), ...times },
    });
}
