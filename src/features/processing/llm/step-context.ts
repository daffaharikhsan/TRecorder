import "server-only";
import { and, asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { documents, glossaryTerms, meetings, participants, segments, type Speaker } from "@/db/schema";
import type { MeetingContext } from "@/features/processing/prompts/meeting-context";
import { paragraphs } from "@/features/processing/text/paragraphs";
import { transcriptLines, type SegLike } from "@/features/processing/text/transcript-lines";
import { namesOf } from "@/shared/lib/speaker-names";

type Meeting = typeof meetings.$inferSelect;

/** Bahan yang dipakai semua langkah LLM. */
export type StepContext = {
  meeting: Meeting;
  llm: MeetingContext;
  segs: SegLike[];
  names: Record<string, string>;
  roster: Speaker[];
  tidy: string | null;
};

/** Ringkasan konteks hanya dipakai bila dibuat dari konteks yang sekarang. */
function currentBrief({ context, options }: Meeting) {
  if (options.contextBrief?.source !== context) return null;
  return options.contextBrief?.text || null;
}

export async function loadStepContext(meeting: Meeting): Promise<StepContext> {
  const [segs, parts, docs, terms] = await Promise.all([
    db
      .select({ id: segments.id, startSec: segments.startSec, text: segments.text, flag: segments.flag, speakerLabel: segments.speakerLabel })
      .from(segments)
      .where(eq(segments.meetingId, meeting.id))
      .orderBy(asc(segments.startSec), asc(segments.idx)),
    db.select().from(participants).where(eq(participants.meetingId, meeting.id)),
    db.select().from(documents).where(and(eq(documents.meetingId, meeting.id), eq(documents.kind, "tidy"))),
    db.select({ term: glossaryTerms.term }).from(glossaryTerms),
  ]);
  return {
    meeting,
    llm: {
      context: meeting.context,
      brief: currentBrief(meeting),
      glossary: meeting.glossary,
      glossaryGlobal: terms.map((t) => t.term),
    },
    segs,
    names: namesOf(parts),
    roster: parts.map((p) => ({ label: p.speakerLabel ?? "", name: p.name, role: p.role, notes: null })),
    tidy: docs[0]?.content ?? null,
  };
}

/** Sumber notulen & terjemahan: teks rapi bila ada, selain itu baris transkrip. */
export const sourceLines = (c: StepContext) => (c.tidy ? paragraphs(c.tidy) : transcriptLines(c.segs, c.names));
