import "server-only";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { processingSteps, type SpeechRegion, type StepState } from "@/db/schema";
import { RateLimited } from "@/features/processing/ai/rate-limit";
import { transcribeAudio, type TranscribeOpts } from "@/features/processing/ai/transcribe-audio";
import { WHISPER_BEST, WHISPER_TURBO } from "@/features/processing/ai/whisper-models";
import { turboAcceptable } from "@/features/processing/transcription/turbo-acceptable";
import { loggable } from "@/shared/lib/error-message";

/** Menunggu sesingkat ini tidak sebanding dengan pindah model. */
const SWITCH_AFTER_SEC = 120;

type Request = {
  meetingId: string;
  idx: number;
  audio: Buffer;
  opts: TranscribeOpts;
  regions: SpeechRegion[];
  noTurbo: boolean;
};

const transcribeStep = (meetingId: string) => and(eq(processingSteps.meetingId, meetingId), eq(processingSteps.step, "transcribe"));

async function loadState(meetingId: string): Promise<StepState> {
  const row = await db.query.processingSteps.findFirst({ where: transcribeStep(meetingId), columns: { state: true } });
  return row?.state ?? { i: 0, n: 0 };
}

/** Catat potongan ini sebagai diterima/ditolak dari turbo (ditolak = tidak dicoba turbo lagi). */
async function recordTurbo({ meetingId, idx }: Request, state: StepState, accepted: boolean) {
  const key = accepted ? "turboUsed" : "turboRejected";
  await db
    .update(processingSteps)
    .set({ state: { ...state, [key]: [...new Set([...(state[key] ?? []), idx])] } })
    .where(transcribeStep(meetingId));
}

/** Pakai model satunya; bila gagal juga, lempar alasan menunggu yang paling tepat. */
async function transcribeWithOther({ audio, opts }: Request, model: string, quota: RateLimited) {
  try {
    return await transcribeAudio(audio, { ...opts, model });
  } catch (e) {
    // Dua-duanya habis → tunggu yang pulih lebih dulu. Gangguan lain → tunggu model pilihan.
    if (e instanceof RateLimited && e.waitSec < quota.waitSec) throw e;
    if (!(e instanceof RateLimited)) console.error("[whisper cadangan]", loggable(e));
    throw quota;
  }
}

/** Turbo menggantikan large-v3 hanya bila hasilnya lolos `turboAcceptable`. */
async function transcribeWithTurbo(req: Request, quota: RateLimited) {
  if (req.noTurbo) throw quota;
  const state = await loadState(req.meetingId);
  if (state.turboRejected?.includes(req.idx)) throw quota;
  const result = await transcribeWithOther(req, WHISPER_TURBO, quota);
  const accepted = turboAcceptable(result.segments, req.regions);
  await recordTurbo(req, state, accepted);
  if (!accepted) throw quota;
  return result;
}

/**
 * Kuota Whisper dihitung per model, jadi saat model pilihan habis, model satunya dipakai.
 * Large-v3 → turbo hanya bila hasilnya lolos `turboAcceptable`; bila tidak, potongan ini
 * menunggu large-v3. Turbo → large-v3 selalu boleh (lebih akurat).
 */
export async function transcribeWithBoth(req: Request) {
  try {
    return await transcribeAudio(req.audio, req.opts);
  } catch (e) {
    if (!(e instanceof RateLimited) || e.fullWaitSec <= SWITCH_AFTER_SEC) throw e;
    if (req.opts.model === WHISPER_BEST) return transcribeWithTurbo(req, e);
    return transcribeWithOther(req, WHISPER_BEST, e);
  }
}
