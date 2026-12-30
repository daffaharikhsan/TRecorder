"use server";

import { eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { meetings } from "@/db/schema";
import { requireSession } from "@/features/auth/server/require-session";
import { cleanTitle } from "@/features/meetings/server/meeting-input";

export async function renameMeeting(meetingId: string, title: string) {
  await requireSession();
  const t = cleanTitle(title);
  if (!t) return;
  await db
    .update(meetings)
    .set({ title: t, options: sql`${meetings.options} || '{"autoTitle": false}'::jsonb` })
    .where(eq(meetings.id, meetingId));
  revalidatePath("/", "layout");
}
