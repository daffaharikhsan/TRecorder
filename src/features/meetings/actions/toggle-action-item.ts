"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { actionItems } from "@/db/schema";
import { requireSession } from "@/features/auth/server/require-session";

export async function toggleActionItem(id: number, done: boolean) {
  await requireSession();
  await db.update(actionItems).set({ done }).where(eq(actionItems.id, id));
  revalidatePath("/", "layout");
}
