import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { actionItems, decisions, meetings, minutes, topics } from "@/db/schema";
import { mergeParticipants } from "@/features/processing/llm/merge-participants";
import { cleanValue } from "@/features/processing/llm/clean-value";
import type { Minutes } from "@/features/processing/prompts/minutes-schema";

async function replaceMinutes(meetingId: string, m: Minutes, model: string) {
  await db.batch([
    db.delete(minutes).where(eq(minutes.meetingId, meetingId)),
    db.delete(topics).where(eq(topics.meetingId, meetingId)),
    db.delete(decisions).where(eq(decisions.meetingId, meetingId)),
    db.delete(actionItems).where(eq(actionItems.meetingId, meetingId)),
    db.insert(minutes).values({ meetingId, summary: m.ringkasan, raw: m, model }),
  ]);
}

async function insertTopics(meetingId: string, items: Minutes["topik"]) {
  if (!items.length) return;
  await db.insert(topics).values(items.map((t, ord) => ({ meetingId, ord, title: t.judul, points: t.poin })));
}

async function insertDecisions(meetingId: string, items: Minutes["keputusan"]) {
  if (!items.length) return;
  await db
    .insert(decisions)
    .values(items.map((d, ord) => ({ meetingId, ord, text: d.teks, needsConfirmation: d.perlu_konfirmasi })));
}

async function insertActionItems(meetingId: string, items: Minutes["action_items"]) {
  if (!items.length) return;
  await db.insert(actionItems).values(
    items.map((a, ord) => ({
      meetingId,
      ord,
      task: a.tugas,
      pic: cleanValue(a.pic),
      due: cleanValue(a.tenggat),
      needsConfirmation: a.perlu_konfirmasi,
    })),
  );
}

async function applyAutoTitle(meeting: typeof meetings.$inferSelect, title: string) {
  if (!meeting.options.autoTitle || !title.trim()) return;
  await db.update(meetings).set({ title: title.trim().slice(0, 200) }).where(eq(meetings.id, meeting.id));
}

export async function saveMinutes(meeting: typeof meetings.$inferSelect, m: Minutes, model: string) {
  await replaceMinutes(meeting.id, m, model);
  await insertTopics(meeting.id, m.topik);
  await insertDecisions(meeting.id, m.keputusan);
  await insertActionItems(meeting.id, m.action_items);
  await mergeParticipants(meeting.id, m.peserta);
  await applyAutoTitle(meeting, m.judul);
}
