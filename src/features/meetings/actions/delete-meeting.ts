"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { meetings } from "@/db/schema";
import { requireSession } from "@/features/auth/server/require-session";
import { deleteMeetingAudio } from "@/features/processing/transcription/audio-storage";

export async function deleteMeeting(meetingId: string) {
  await requireSession();
  await deleteMeetingAudio(meetingId);
  await db.delete(meetings).where(eq(meetings.id, meetingId));
  revalidatePath("/", "layout");
  redirect("/");
}
