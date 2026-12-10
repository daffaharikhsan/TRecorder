import "server-only";
import { asc, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  actionItems,
  audioChunks,
  decisions,
  documents,
  meetings,
  minutes,
  participants,
  processingSteps,
  segments,
  topics,
} from "@/db/schema";

const labelNo = (l: string | null) => (l && /^P\d+$/.test(l) ? Number(l.slice(1)) : 999);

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

export async function getMeetingDetail(id: string) {
  const meeting = await db.query.meetings.findFirst({ where: eq(meetings.id, id) });
  if (!meeting) return null;
  const [chunks, steps, segs, mins, tops, decs, acts, docs, people] = await Promise.all([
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
    db
      .select({ step: processingSteps.step, status: processingSteps.status, detail: processingSteps.detail, state: processingSteps.state })
      .from(processingSteps)
      .where(eq(processingSteps.meetingId, id)),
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
    db.select({ summary: minutes.summary, raw: minutes.raw }).from(minutes).where(eq(minutes.meetingId, id)),
    db.select({ title: topics.title, points: topics.points }).from(topics).where(eq(topics.meetingId, id)).orderBy(asc(topics.ord)),
    db
      .select({ text: decisions.text, needsConfirmation: decisions.needsConfirmation })
      .from(decisions)
      .where(eq(decisions.meetingId, id))
      .orderBy(asc(decisions.ord)),
    db
      .select({
        id: actionItems.id,
        task: actionItems.task,
        pic: actionItems.pic,
        due: actionItems.due,
        done: actionItems.done,
        needsConfirmation: actionItems.needsConfirmation,
      })
      .from(actionItems)
      .where(eq(actionItems.meetingId, id))
      .orderBy(asc(actionItems.ord)),
    db.select({ kind: documents.kind, lang: documents.lang, content: documents.content }).from(documents).where(eq(documents.meetingId, id)),
    db
      .select({ speakerLabel: participants.speakerLabel, name: participants.name, role: participants.role })
      .from(participants)
      .where(eq(participants.meetingId, id)),
  ]);

  const minutesData = mins[0]
    ? {
        summary: mins[0].summary,
        topics: tops,
        decisions: decs,
        actionItems: acts,
        openQuestions: (mins[0].raw as { pertanyaan_terbuka?: string[] } | null)?.pertanyaan_terbuka ?? [],
      }
    : null;

  return {
    meeting,
    chunks,
    steps,
    segments: segs,
    minutes: minutesData,
    tidy: docs.find((d) => d.kind === "tidy")?.content ?? null,
    translation: docs.find((d) => d.kind === "translation") ?? null,
    // Urut numerik (P2 sebelum P10); tanpa label di akhir.
    participants: people.sort((a, b) => labelNo(a.speakerLabel) - labelNo(b.speakerLabel)),
  };
}
