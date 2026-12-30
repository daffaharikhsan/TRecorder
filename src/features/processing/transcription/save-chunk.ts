import "server-only";
import { and, between, eq } from "drizzle-orm";
import { db } from "@/db";
import { audioChunks, segments } from "@/db/schema";
import type { Transcription } from "@/features/processing/ai/transcribe-audio";
import { toTaiwan } from "@/features/processing/text/to-taiwan";
import type { ClaimedChunk } from "@/features/processing/transcription/claim-chunk";
import { findInaudible } from "@/features/processing/transcription/find-inaudible";
import { flagFor } from "@/features/processing/transcription/segment-flag";

const SEG_STRIDE = 100_000; // idx segmen = idx potongan × stride + urutan

function segmentRows(meetingId: string, chunk: ClaimedChunk, result: Transcription): (typeof segments.$inferInsert)[] {
  const base = chunk.idx * SEG_STRIDE;
  const spoken = result.segments.filter((s) => s.text.trim());
  const heard = spoken.map((s, i) => ({
    meetingId,
    idx: base + i,
    startSec: chunk.start_sec + s.start,
    endSec: chunk.start_sec + s.end,
    text: toTaiwan(s.text.trim()), // Teks asli (raw_text) tetap persis keluaran Whisper
    flag: flagFor(s),
    avgLogprob: s.avg_logprob ?? null,
    noSpeechProb: s.no_speech_prob ?? null,
    compressionRatio: s.compression_ratio ?? null,
  }));
  const inaudible = findInaudible(chunk.speech_regions ?? [], spoken.map((s) => [s.start, s.end])).map(([s, e], j) => ({
    meetingId,
    idx: base + SEG_STRIDE / 2 + j,
    startSec: chunk.start_sec + s,
    endSec: chunk.start_sec + e,
    text: "",
    flag: "inaudible" as const,
  }));
  return [...heard, ...inaudible];
}

/** Ganti segmen potongan ini dengan hasil baru (aman bila diulang) lalu tandai selesai. */
export async function saveChunk(meetingId: string, chunk: ClaimedChunk, result: Transcription) {
  const base = chunk.idx * SEG_STRIDE;
  const rows = segmentRows(meetingId, chunk, result);
  const clear = db
    .delete(segments)
    .where(and(eq(segments.meetingId, meetingId), between(segments.idx, base, base + SEG_STRIDE - 1)));
  const mark = db
    .update(audioChunks)
    .set({ status: "done", rawText: result.text, error: null })
    .where(eq(audioChunks.id, chunk.id));
  if (!rows.length) {
    await db.batch([clear, mark]);
    return;
  }
  await db.batch([clear, db.insert(segments).values(rows), mark]);
}
