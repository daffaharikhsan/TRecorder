import "server-only";
import { desc } from "drizzle-orm";
import { db } from "@/db";
import { meetings } from "@/db/schema";

export async function listMeetings() {
  return db
    .select({
      id: meetings.id,
      title: meetings.title,
      createdAt: meetings.createdAt,
      durationSec: meetings.durationSec,
      status: meetings.status,
    })
    .from(meetings)
    .orderBy(desc(meetings.createdAt))
    .limit(300);
}
