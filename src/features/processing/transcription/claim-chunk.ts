import "server-only";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import type { SpeechRegion } from "@/db/schema";

export type ClaimedChunk = {
  id: number;
  idx: number;
  blob_url: string | null;
  start_sec: number;
  speech_regions: SpeechRegion[] | null;
  attempts: number;
};

/**
 * Klaim potongan berikutnya secara atomik. Potongan diproses berurutan karena teks potongan
 * sebelumnya dipakai sebagai prompt; klaim yang terlalu lama dianggap basi.
 */
export async function claimNextChunk(meetingId: string): Promise<ClaimedChunk | undefined> {
  const { rows } = await db.execute<ClaimedChunk>(sql`
    UPDATE audio_chunk SET status = 'transcribing', claimed_at = now(), attempts = attempts + 1
    WHERE id = (
      SELECT id FROM audio_chunk WHERE meeting_id = ${meetingId} AND status <> 'done' ORDER BY idx LIMIT 1
    ) AND (status IN ('uploaded', 'error') OR claimed_at IS NULL OR claimed_at < now() - interval '6 minutes')
    RETURNING id, idx, blob_url, start_sec, speech_regions, attempts`);
  return rows[0];
}
