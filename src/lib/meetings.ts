import "server-only";
import { asc, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { audioChunks, meetings, processingSteps, segments } from "@/db/schema";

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
export type MeetingListItem = Awaited<ReturnType<typeof listMeetings>>[number];

export async function getMeetingDetail(id: string) {
  const meeting = await db.query.meetings.findFirst({ where: eq(meetings.id, id) });
  if (!meeting) return null;
  const [chunks, steps, segs] = await Promise.all([
    db
      .select({
        idx: audioChunks.idx,
        status: audioChunks.status,
        startSec: audioChunks.startSec,
        durationSec: audioChunks.durationSec,
        rawText: audioChunks.rawText,
        error: audioChunks.error,
      })
      .from(audioChunks)
      .where(eq(audioChunks.meetingId, id))
      .orderBy(asc(audioChunks.idx)),
    db.select().from(processingSteps).where(eq(processingSteps.meetingId, id)),
    db
      .select({
        id: segments.id,
        startSec: segments.startSec,
        endSec: segments.endSec,
        text: segments.text,
        flag: segments.flag,
        speakerLabel: segments.speakerLabel,
      })
      .from(segments)
      .where(eq(segments.meetingId, id))
      .orderBy(asc(segments.startSec), asc(segments.idx)),
  ]);
  return { meeting, chunks, steps, segments: segs };
}
export type MeetingDetail = NonNullable<Awaited<ReturnType<typeof getMeetingDetail>>>;
