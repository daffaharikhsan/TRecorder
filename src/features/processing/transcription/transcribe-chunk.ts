import "server-only";
import { db } from "@/db";
import { glossaryTerms, meetings } from "@/db/schema";
import { hasCjk } from "@/features/processing/text/cjk";
import { readAudio } from "@/features/processing/transcription/audio-storage";
import type { ClaimedChunk } from "@/features/processing/transcription/claim-chunk";
import { transcribeWithBoth } from "@/features/processing/transcription/transcribe-with-both";
import { buildWhisperPrompt } from "@/features/processing/transcription/whisper-prompt";

type Meeting = typeof meetings.$inferSelect;
export type ChunkText = { idx: number; rawText: string | null };

/** Urutan potongan (mulai 1); nomor `idx` bisa berlubang bila ada bagian yang gagal terunggah. */
export const chunkNo = (chunks: ChunkText[], idx: number) => chunks.findIndex((c) => c.idx === idx) + 1;

const splitTerms = (s: string | null) => (s ?? "").split(/[,\n]/).map((t) => t.trim()).filter(Boolean);

/**
 * Mode AUTO (rapat campuran bahasa): jangan pancing dengan teks potongan sebelumnya,
 * karena Whisper cenderung ikut bahasa prompt dan malah menerjemahkan.
 */
function previousText(meeting: Meeting, chunks: ChunkText[], idx: number) {
  if (!meeting.language) return null;
  return chunks[chunkNo(chunks, idx) - 2]?.rawText ?? null;
}

/** Ada tanda rapat memakai Mandarin/Jepang/Korea → jangan pakai turbo sama sekali. */
function isCjkLikely(meeting: Meeting, chunks: ChunkText[]) {
  if (/^(zh|yue|ja|ko)$/.test(meeting.language ?? "")) return true;
  return [meeting.context, meeting.glossary, ...chunks.map((c) => c.rawText)].some(hasCjk);
}

export async function transcribeChunk(meeting: Meeting, chunks: ChunkText[], chunk: ClaimedChunk) {
  if (!chunk.blob_url) throw new Error("Audio potongan sudah tidak tersedia");
  const terms = await db.select({ term: glossaryTerms.term }).from(glossaryTerms);
  const glossary = [...splitTerms(meeting.glossary), ...terms.map((g) => g.term)];
  return transcribeWithBoth({
    meetingId: meeting.id,
    idx: chunk.idx,
    audio: await readAudio(chunk.blob_url),
    opts: {
      model: meeting.whisperModel,
      language: meeting.language,
      prompt: buildWhisperPrompt(glossary, previousText(meeting, chunks, chunk.idx)),
    },
    regions: chunk.speech_regions ?? [],
    noTurbo: isCjkLikely(meeting, chunks) || !!meeting.options.bestWhisperOnly,
  });
}
