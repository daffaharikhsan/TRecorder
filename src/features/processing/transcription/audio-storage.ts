import "server-only";
import { and, eq, isNotNull } from "drizzle-orm";
import { del, get } from "@vercel/blob";
import { db } from "@/db";
import { audioChunks } from "@/db/schema";

export async function readAudio(url: string) {
  const res = await get(url, { access: "private", useCache: false });
  if (!res || res.statusCode !== 200) throw new Error("Audio tidak ditemukan di penyimpanan");
  return Buffer.from(await new Response(res.stream).arrayBuffer());
}

export async function deleteMeetingAudio(meetingId: string) {
  const blobs = await db
    .select({ url: audioChunks.blobUrl })
    .from(audioChunks)
    .where(and(eq(audioChunks.meetingId, meetingId), isNotNull(audioChunks.blobUrl)));
  const urls = blobs.map((b) => b.url!).filter(Boolean);
  if (urls.length) await del(urls);
  await db.update(audioChunks).set({ blobUrl: null }).where(eq(audioChunks.meetingId, meetingId));
}
