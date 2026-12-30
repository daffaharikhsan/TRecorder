"use server";

import { eq } from "drizzle-orm";
import { db } from "@/db";
import { audioChunks, meetings } from "@/db/schema";
import { requireSession } from "@/features/auth/server/require-session";
import { isMeetingId } from "@/features/meetings/lib/meeting-id";

type ChunkInput = {
  meetingId: string;
  idx: number;
  blobUrl: string;
  startSec: number;
  durationSec: number;
  speechRegions: [number, number][];
};

/** Hanya URL Blob milik rapat ini yang diterima. */
function isValidBlob({ meetingId, blobUrl }: ChunkInput) {
  const url = new URL(blobUrl);
  if (!isMeetingId(meetingId)) return false;
  return url.hostname.endsWith(".blob.vercel-storage.com") && url.pathname.startsWith(`/meetings/${meetingId}/`);
}

export async function registerChunk(input: ChunkInput) {
  await requireSession();
  if (!isValidBlob(input)) throw new Error("Data potongan tidak valid");
  // Potongan hanya boleh ditambahkan selama fase unggah (unggah ulang yang telat tidak
  // boleh membuat potongan baru setelah transkrip selesai & audio dibersihkan).
  const meeting = await db.query.meetings.findFirst({ where: eq(meetings.id, input.meetingId), columns: { status: true } });
  if (meeting?.status !== "uploading") throw new Error("Rapat ini sudah tidak menerima audio");
  const values = {
    meetingId: input.meetingId,
    idx: Math.floor(input.idx),
    blobUrl: input.blobUrl,
    startSec: input.startSec,
    durationSec: input.durationSec,
    speechRegions: input.speechRegions,
    status: "uploaded" as const,
  };
  await db
    .insert(audioChunks)
    .values(values)
    .onConflictDoUpdate({ target: [audioChunks.meetingId, audioChunks.idx], set: values });
}
