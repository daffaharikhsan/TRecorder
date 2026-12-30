import "server-only";
import { and, eq } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";
import { db } from "@/db";
import { actionItems, decisions, documents, minutes, participants, segments, topics } from "@/db/schema";
import type { LlmStep } from "@/features/processing/steps/llm-steps";

const clearDocument = (meetingId: string, kind: "tidy" | "translation") =>
  db.delete(documents).where(and(eq(documents.meetingId, meetingId), eq(documents.kind, kind)));

/** Query penghapus hasil lama tiap langkah LLM. */
const CLEAR: Record<LlmStep, (meetingId: string) => BatchItem<"pg">[]> = {
  speakers: (id: string) => [
    db.update(segments).set({ speakerLabel: null }).where(eq(segments.meetingId, id)),
    db.delete(participants).where(eq(participants.meetingId, id)),
  ],
  tidy: (id: string) => [clearDocument(id, "tidy")],
  translate: (id: string) => [clearDocument(id, "translation")],
  minutes: (id: string) => [
    db.delete(minutes).where(eq(minutes.meetingId, id)),
    db.delete(topics).where(eq(topics.meetingId, id)),
    db.delete(decisions).where(eq(decisions.meetingId, id)),
    db.delete(actionItems).where(eq(actionItems.meetingId, id)),
  ],
};

/** Query (belum dijalankan) untuk mengosongkan hasil langkah yang dipilih. */
export const clearResults = (meetingId: string, steps: Record<LlmStep, boolean>) =>
  (Object.keys(CLEAR) as LlmStep[]).filter((step) => steps[step]).flatMap((step) => CLEAR[step](meetingId));
