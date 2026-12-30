import "server-only";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { actionItems, decisions, minutes, topics } from "@/db/schema";

const loadMinutesRow = (id: string) =>
  db.select({ summary: minutes.summary, raw: minutes.raw }).from(minutes).where(eq(minutes.meetingId, id));

const loadTopics = (id: string) =>
  db.select({ title: topics.title, points: topics.points }).from(topics).where(eq(topics.meetingId, id)).orderBy(asc(topics.ord));

const loadDecisions = (id: string) =>
  db
    .select({ text: decisions.text, needsConfirmation: decisions.needsConfirmation })
    .from(decisions)
    .where(eq(decisions.meetingId, id))
    .orderBy(asc(decisions.ord));

const loadActionItems = (id: string) =>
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
    .orderBy(asc(actionItems.ord));

const openQuestions = (raw: unknown) => (raw as { pertanyaan_terbuka?: string[] } | null)?.pertanyaan_terbuka ?? [];

/** Notulen lengkap sebuah rapat; null bila belum dibuat. */
export async function getMinutes(meetingId: string) {
  const [rows, topicRows, decisionRows, actionRows] = await Promise.all([
    loadMinutesRow(meetingId),
    loadTopics(meetingId),
    loadDecisions(meetingId),
    loadActionItems(meetingId),
  ]);
  if (!rows[0]) return null;
  return {
    summary: rows[0].summary,
    topics: topicRows,
    decisions: decisionRows,
    actionItems: actionRows,
    openQuestions: openQuestions(rows[0].raw),
  };
}
