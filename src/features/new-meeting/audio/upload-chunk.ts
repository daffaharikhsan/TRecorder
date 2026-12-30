import { upload } from "@vercel/blob/client";
import { registerChunk } from "@/features/meetings/actions/register-chunk";
import type { AudioChunk } from "@/features/new-meeting/audio/process-audio";

const MAX_ATTEMPTS = 3;

type Upload = {
  meetingId: string;
  idx: number;
  chunk: AudioChunk;
  /** Posisi berkas ini di dalam rapat (detik). */
  offsetSec: number;
  onProgress?: (ratio: number) => void;
};

async function uploadOnce({ meetingId, idx, chunk, offsetSec, onProgress }: Upload) {
  const res = await upload(`meetings/${meetingId}/${idx}.ogg`, chunk.blob, {
    access: "private",
    handleUploadUrl: "/api/blob",
    contentType: "audio/ogg",
    onUploadProgress: (e) => onProgress?.(e.percentage / 100),
    // Koneksi menggantung jangan sampai membuat tombol Stop menunggu selamanya.
    abortSignal: AbortSignal.timeout(5 * 60_000),
  });
  await registerChunk({
    meetingId,
    idx,
    blobUrl: res.url,
    startSec: offsetSec + chunk.startSec,
    durationSec: chunk.durationSec,
    speechRegions: chunk.speech,
  });
}

/** Unggah satu potongan langsung ke Vercel Blob (privat), lalu catat di database. Diulang ≤3×. */
export async function uploadChunk(job: Upload) {
  let lastError: unknown;
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      return await uploadOnce(job);
    } catch (e) {
      lastError = e;
      await new Promise((r) => setTimeout(r, 1500 * attempt));
    }
  }
  throw lastError instanceof Error ? lastError : new Error("Unggah gagal");
}
