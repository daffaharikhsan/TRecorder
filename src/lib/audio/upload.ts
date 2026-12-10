import { upload } from "@vercel/blob/client";
import { registerChunk } from "@/app/(app)/actions";
import type { AudioChunk } from "./process";

/** Unggah satu potongan langsung ke Vercel Blob (privat), lalu catat di database. Diulang ≤3×. */
export async function uploadChunk(
  meetingId: string,
  idx: number,
  chunk: AudioChunk,
  offsetSec: number,
  onProgress?: (ratio: number) => void,
) {
  let lastError: unknown;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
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
      return;
    } catch (e) {
      lastError = e;
      await new Promise((r) => setTimeout(r, 1500 * attempt));
    }
  }
  throw lastError instanceof Error ? lastError : new Error("Unggah gagal");
}

export const fmtMB = (bytes: number) => `${(bytes / 1024 / 1024).toLocaleString("id-ID", { maximumFractionDigits: 1 })} MB`;
