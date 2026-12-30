import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { participants } from "@/db/schema";
import { cleanValue } from "@/features/processing/llm/clean-value";
import type { Minutes } from "@/features/processing/prompts/minutes-schema";

/** Lengkapi peserta: nama/peran dari notulen mengisi yang masih kosong. */
export async function mergeParticipants(meetingId: string, people: Minutes["peserta"]) {
  const existing = await db.select().from(participants).where(eq(participants.meetingId, meetingId));
  for (const p of people) {
    const name = cleanValue(p.nama);
    const role = cleanValue(p.peran);
    const match = existing.find((e) => (p.label && e.speakerLabel === p.label) || (name && e.name === name));
    if (match) {
      await db
        .update(participants)
        .set({ name: match.name ?? name, role: match.role ?? role })
        .where(eq(participants.id, match.id));
      continue;
    }
    if (!name && !role) continue;
    await db.insert(participants).values({ meetingId, speakerLabel: cleanValue(p.label), name, role });
  }
}
