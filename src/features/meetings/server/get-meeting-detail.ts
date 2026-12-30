import "server-only";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { audioChunks, documents, meetings, participants, processingSteps, segments } from "@/db/schema";
import { getMinutes } from "@/features/meetings/server/get-minutes";

const loadChunks = (id: string) =>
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
    .orderBy(asc(audioChunks.idx));

const loadSteps = (id: string) =>
  db
    .select({ step: processingSteps.step, status: processingSteps.status, detail: processingSteps.detail, state: processingSteps.state })
    .from(processingSteps)
    .where(eq(processingSteps.meetingId, id));

const loadSegments = (id: string) =>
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
    .orderBy(asc(segments.startSec), asc(segments.idx));

const loadDocuments = (id: string) =>
  db.select({ kind: documents.kind, lang: documents.lang, content: documents.content }).from(documents).where(eq(documents.meetingId, id));

const loadParticipants = (id: string) =>
  db
    .select({ speakerLabel: participants.speakerLabel, name: participants.name, role: participants.role })
    .from(participants)
    .where(eq(participants.meetingId, id));

/** Urutan label pembicara: numerik (P2 sebelum P10); tanpa label di akhir. */
const labelNo = (l: string | null) => (l && /^P\d+$/.test(l) ? Number(l.slice(1)) : 999);

export type MeetingDetail = NonNullable<Awaited<ReturnType<typeof getMeetingDetail>>>;

export async function getMeetingDetail(id: string) {
  const meeting = await db.query.meetings.findFirst({ where: eq(meetings.id, id) });
  if (!meeting) return null;
  const [chunks, steps, segs, minutes, docs, people] = await Promise.all([
    loadChunks(id),
    loadSteps(id),
    loadSegments(id),
    getMinutes(id),
    loadDocuments(id),
    loadParticipants(id),
  ]);
  return {
    meeting,
    chunks,
    steps,
    segments: segs,
    minutes,
    tidy: docs.find((d) => d.kind === "tidy")?.content ?? null,
    translation: docs.find((d) => d.kind === "translation") ?? null,
    participants: people.sort((a, b) => labelNo(a.speakerLabel) - labelNo(b.speakerLabel)),
  };
}
