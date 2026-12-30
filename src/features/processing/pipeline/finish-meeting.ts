import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { meetings, processingSteps } from "@/db/schema";
import { stepLabel } from "@/features/processing/steps/step-labels";

type StepRow = Pick<typeof processingSteps.$inferSelect, "step" | "status" | "detail" | "state">;

/** Peringatan dari langkah yang gagal atau memakai model cadangan; null bila semua lancar. */
function collectWarnings(steps: StepRow[]) {
  const failed = steps.filter((s) => s.status === "error").map((s) => `${stepLabel(s.step)}: ${s.detail}`);
  const backup = steps
    .filter((s) => s.status === "done" && s.state?.backup)
    .map((s) => `${stepLabel(s.step)}: dibuat dengan model cadangan karena kuota harian habis — bisa diproses ulang besok`);
  return [...failed, ...backup].join("\n") || null;
}

export async function finishMeeting(meetingId: string) {
  const steps = await db
    .select({ step: processingSteps.step, status: processingSteps.status, detail: processingSteps.detail, state: processingSteps.state })
    .from(processingSteps)
    .where(eq(processingSteps.meetingId, meetingId));
  await db.update(meetings).set({ status: "done", error: collectWarnings(steps) }).where(eq(meetings.id, meetingId));
}
