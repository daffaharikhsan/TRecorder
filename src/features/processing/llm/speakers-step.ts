import "server-only";
import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { participants, type Speaker } from "@/db/schema";
import type { StepContext } from "@/features/processing/llm/step-context";
import { backupTag, nothingToDo, partLabel, withBackup, type StepHandler } from "@/features/processing/llm/step-outcome";
import { batchBudget } from "@/features/processing/prompts/batch-budget";
import { labelSpeakers } from "@/features/processing/prompts/label-speakers";
import { batchLines } from "@/features/processing/text/batch-lines";

type LineLabel = { id: number; speaker: string };

const isLabel = (s: string) => /^P\d{1,2}$/.test(s);

/** Baris berformat "id|teks" untuk segmen yang terdengar. */
const speakerLines = (c: StepContext) => c.segs.filter((x) => x.flag !== "inaudible").map((x) => `${x.id}|${x.text}`);

/** Buang label yang formatnya salah atau menunjuk baris di luar bagian ini. */
function validLabels(labels: LineLabel[], batch: string[]) {
  const ids = new Set(batch.map((l) => Number(l.split("|")[0])));
  return labels.filter((l) => ids.has(l.id) && isLabel(l.speaker));
}

async function saveLabels(meetingId: string, labels: LineLabel[]) {
  if (!labels.length) return;
  const values = sql.join(labels.map((l) => sql`(${l.id}::int, ${l.speaker}::text)`), sql`, `);
  await db.execute(sql`
        UPDATE segment SET speaker_label = v.s FROM (VALUES ${values}) AS v(id, s)
        WHERE segment.id = v.id AND segment.meeting_id = ${meetingId}`);
}

async function replaceParticipants(meetingId: string, roster: Speaker[]) {
  await db.delete(participants).where(eq(participants.meetingId, meetingId));
  if (!roster.length) return;
  await db.insert(participants).values(roster.map((r) => ({ meetingId, speakerLabel: r.label, name: r.name, role: r.role })));
}

export const speakersStep: StepHandler = async (c, s) => {
  const batches = batchLines(speakerLines(c), batchBudget("speakers", c.llm));
  const n = batches.length;
  const i = s?.i ?? 0;
  if (!n) return nothingToDo("Tidak ada ucapan");

  const res = await labelSpeakers(c.llm, batches[i], s?.roster ?? [], { i, n });
  await saveLabels(c.meeting.id, validLabels(res.lines, batches[i]));

  const roster = res.roster.filter((r) => isLabel(r.label));
  const backup = withBackup(s, res.model);
  const state = { i: i + 1, n, roster, backup };
  if (i + 1 < n) return { state, finished: false, detail: partLabel(i + 1, n) };

  await replaceParticipants(c.meeting.id, roster);
  return { state, finished: true, detail: `${roster.length} pembicara${backupTag(backup)}` };
};
