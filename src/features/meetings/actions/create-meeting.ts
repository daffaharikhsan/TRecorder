"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { meetings } from "@/db/schema";
import { requireSession } from "@/features/auth/server/require-session";
import { cleanInput, defaultTitle } from "@/features/meetings/server/meeting-input";
import type { MeetingInput } from "@/features/meetings/types";
import { cleanText } from "@/shared/lib/clean-text";

export async function createMeeting(input: MeetingInput & { source: "upload" | "record"; sourceName?: string }) {
  await requireSession();
  const c = cleanInput(input);
  const [row] = await db
    .insert(meetings)
    .values({
      ...c,
      title: c.title || defaultTitle(input.source, input.sourceName),
      source: input.source,
      sourceName: cleanText(input.sourceName ?? "", 255) || null,
      recordedAt: new Date(),
      status: "uploading",
    })
    .returning({ id: meetings.id });
  revalidatePath("/", "layout");
  return row.id;
}
