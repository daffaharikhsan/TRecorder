import "server-only";
import { and, asc, between, eq, isNotNull, sql } from "drizzle-orm";
import { del, get } from "@vercel/blob";
import { db } from "@/db";
import { audioChunks, glossaryTerms, meetings, processingSteps, segments, type SpeechRegion } from "@/db/schema";
import { RateLimited, transcribeAudio } from "./groq";
import { buildWhisperPrompt, findInaudible, flagFor } from "./transcript";

/**
 * Pipeline digerakkan browser: setiap panggilan mengerjakan SATU unit kerja
 * (satu potongan audio / satu langkah) agar selalu di bawah batas durasi fungsi Vercel.
 * Status tersimpan di database, jadi bisa dilanjutkan dari perangkat mana pun.
 */
export type StepResult =
  | { state: "uploading" }
  | { state: "working"; done: number; total: number; warning?: string }
  | { state: "busy"; done: number; total: number }
  | { state: "wait"; waitSec: number; done: number; total: number }
  | { state: "done" }
  | { state: "error"; error: string };

type StepKey = (typeof processingSteps.$inferInsert)["step"];
type StepStatus = NonNullable<(typeof processingSteps.$inferInsert)["status"]>;

const MAX_ATTEMPTS = 3;
const SEG_STRIDE = 100_000; // idx segmen = idx potongan × stride + urutan

export async function setStep(meetingId: string, step: StepKey, status: StepStatus, detail?: string | null) {
  const now = new Date();
  const times = {
    startedAt: status === "running" ? now : undefined,
    finishedAt: status === "done" || status === "error" || status === "skipped" ? now : undefined,
  };
  await db
    .insert(processingSteps)
    .values({ meetingId, step, status, detail, ...times })
    .onConflictDoUpdate({
      target: [processingSteps.meetingId, processingSteps.step],
      set: { status, ...(detail !== undefined && { detail }), ...times },
    });
}

async function readBlob(url: string) {
  const res = await get(url, { access: "private", useCache: false });
  if (!res || res.statusCode !== 200) throw new Error("Audio tidak ditemukan di penyimpanan");
  return Buffer.from(await new Response(res.stream).arrayBuffer());
}

const splitTerms = (s: string | null) => (s ?? "").split(/[,\n]/).map((t) => t.trim()).filter(Boolean);

export async function runStep(meetingId: string): Promise<StepResult> {
  const meeting = await db.query.meetings.findFirst({ where: eq(meetings.id, meetingId) });
  if (!meeting) return { state: "error", error: "Rapat tidak ditemukan" };
  if (meeting.status === "uploading") return { state: "uploading" };
  if (meeting.status === "done") return { state: "done" };
  if (meeting.status === "error") return { state: "error", error: meeting.error ?? "Gagal" };

  const chunks = await db
    .select({ idx: audioChunks.idx, status: audioChunks.status, rawText: audioChunks.rawText })
    .from(audioChunks)
    .where(eq(audioChunks.meetingId, meetingId))
    .orderBy(asc(audioChunks.idx));
  const total = chunks.length;
  const done = chunks.filter((c) => c.status === "done").length;

  if (done < total) return transcribeNext(meeting, chunks, done, total);
  await finalize(meetingId, chunks);
  return { state: "done" };
}

async function transcribeNext(
  meeting: typeof meetings.$inferSelect,
  chunks: { idx: number; rawText: string | null }[],
  done: number,
  total: number,
): Promise<StepResult> {
  // Klaim potongan berikutnya secara atomik. Potongan diproses berurutan karena
  // teks potongan sebelumnya dipakai sebagai prompt; klaim > 5 menit dianggap basi.
  const { rows } = await db.execute<{
    id: number;
    idx: number;
    blob_url: string | null;
    start_sec: number;
    speech_regions: SpeechRegion[] | null;
    attempts: number;
  }>(sql`
    UPDATE audio_chunk SET status = 'transcribing', claimed_at = now(), attempts = attempts + 1
    WHERE id = (
      SELECT id FROM audio_chunk WHERE meeting_id = ${meeting.id} AND status <> 'done' ORDER BY idx LIMIT 1
    ) AND (status IN ('uploaded', 'error') OR claimed_at < now() - interval '5 minutes')
    RETURNING id, idx, blob_url, start_sec, speech_regions, attempts`);
  const chunk = rows[0];
  if (!chunk) return { state: "busy", done, total };

  await setStep(meeting.id, "transcribe", "running", `Potongan ${chunk.idx + 1}/${total}`);
  try {
    if (!chunk.blob_url) throw new Error("Audio potongan sudah tidak tersedia");
    const terms = (await db.select({ term: glossaryTerms.term }).from(glossaryTerms)).map((g) => g.term);
    const prev = chunks.find((c) => c.idx === chunk.idx - 1)?.rawText ?? null;
    const result = await transcribeAudio(await readBlob(chunk.blob_url), {
      model: meeting.whisperModel,
      language: meeting.language,
      prompt: buildWhisperPrompt([...splitTerms(meeting.glossary), ...terms], prev),
    });

    const base = chunk.idx * SEG_STRIDE;
    const spoken = result.segments.filter((s) => s.text.trim());
    const rows = [
      ...spoken.map((s, i) => ({
        meetingId: meeting.id,
        idx: base + i,
        startSec: chunk.start_sec + s.start,
        endSec: chunk.start_sec + s.end,
        text: s.text.trim(),
        flag: flagFor(s),
        avgLogprob: s.avg_logprob ?? null,
        noSpeechProb: s.no_speech_prob ?? null,
        compressionRatio: s.compression_ratio ?? null,
      })),
      ...findInaudible(chunk.speech_regions ?? [], spoken.map((s) => [s.start, s.end])).map(([s, e], j) => ({
        meetingId: meeting.id,
        idx: base + SEG_STRIDE / 2 + j,
        startSec: chunk.start_sec + s,
        endSec: chunk.start_sec + e,
        text: "",
        flag: "inaudible" as const,
      })),
    ];

    // Hapus dulu segmen potongan ini (aman bila diulang), lalu simpan hasil baru.
    const clear = db
      .delete(segments)
      .where(and(eq(segments.meetingId, meeting.id), between(segments.idx, base, base + SEG_STRIDE - 1)));
    const mark = db
      .update(audioChunks)
      .set({ status: "done", rawText: result.text, error: null })
      .where(eq(audioChunks.id, chunk.id));
    if (rows.length) await db.batch([clear, db.insert(segments).values(rows), mark]);
    else await db.batch([clear, mark]);
    return { state: "working", done: done + 1, total };
  } catch (e) {
    if (e instanceof RateLimited) {
      await db
        .update(audioChunks)
        .set({ status: "uploaded", attempts: sql`${audioChunks.attempts} - 1` })
        .where(eq(audioChunks.id, chunk.id));
      return { state: "wait", waitSec: e.waitSec, done, total };
    }
    const msg = e instanceof Error ? e.message : String(e);
    await db.update(audioChunks).set({ status: "error", error: msg }).where(eq(audioChunks.id, chunk.id));
    if (chunk.attempts >= MAX_ATTEMPTS) {
      const error = `Potongan ${chunk.idx + 1} gagal ditranskrip: ${msg}`;
      await setStep(meeting.id, "transcribe", "error", error);
      await db.update(meetings).set({ status: "error", error }).where(eq(meetings.id, meeting.id));
      return { state: "error", error };
    }
    return { state: "working", done, total, warning: msg };
  }
}

async function finalize(meetingId: string, chunks: { idx: number; rawText: string | null }[]) {
  const rawText = chunks.map((c) => c.rawText?.trim()).filter(Boolean).join(" ");
  await setStep(meetingId, "transcribe", "done", `${chunks.length} potongan`);
  await db.update(meetings).set({ rawText }).where(eq(meetings.id, meetingId));

  // Audio dihapus segera setelah transkrip selesai.
  await setStep(meetingId, "cleanup", "running");
  try {
    await deleteMeetingAudio(meetingId);
    await setStep(meetingId, "cleanup", "done");
  } catch (e) {
    await setStep(meetingId, "cleanup", "error", e instanceof Error ? e.message : String(e));
  }
  await db.update(meetings).set({ status: "done", error: null }).where(eq(meetings.id, meetingId));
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
