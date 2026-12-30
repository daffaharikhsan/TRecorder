"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { audioChunks, meetings } from "@/db/schema";
import { requireSession } from "@/features/auth/server/require-session";
import { setStep } from "@/features/processing/steps/set-step";
import { tryStartProcessing } from "@/features/processing/workflow/start-processing";

/** Ulangi transkripsi setelah gagal (selama audio masih tersimpan). */
export async function retryMeeting(meetingId: string) {
  await requireSession();
  await db
    .update(audioChunks)
    .set({ status: "uploaded", attempts: 0, error: null })
    .where(and(eq(audioChunks.meetingId, meetingId), eq(audioChunks.status, "error")));
  await setStep(meetingId, "transcribe", "pending", null);
  await db.update(meetings).set({ status: "processing", error: null }).where(eq(meetings.id, meetingId));
  await tryStartProcessing(meetingId);
  revalidatePath("/", "layout");
}
