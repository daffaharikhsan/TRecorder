// Konversi & pemotongan audio di browser dengan ffmpeg.wasm (hanya dipakai di client).
import type { FFmpeg } from "@ffmpeg/ffmpeg";
import { discardFFmpeg, exclusive, getFFmpeg } from "@/features/new-meeting/audio/ffmpeg";
import { parseLastTime, parseSilences } from "@/features/new-meeting/audio/ffmpeg-log";
import { clipRanges, planChunks, speechRegions } from "@/features/new-meeting/audio/plan";
import type { Range } from "@/shared/lib/range";

export type AudioChunk = { blob: Blob; startSec: number; durationSec: number; speech: Range[] };
type ProcessedAudio = { durationSec: number; outBytes: number; chunks: AudioChunk[] };

/** Kesalahan isi audio (bukan ffmpeg rusak) — instance ffmpeg tetap bisa dipakai. */
class AudioError extends Error {}

/** Berkas sementara satu pekerjaan di sistem berkas ffmpeg. */
type Job = { id: number; dir: string; out: string; created: string[] };

let seq = 0;
function newJob(): Job {
  const id = ++seq;
  return { id, dir: `/in${id}`, out: `out${id}.ogg`, created: [] };
}

/** Konversi ke Opus sambil mendeteksi hening; mengembalikan log ffmpeg. */
async function convert(ff: FFmpeg, file: File, { dir, out, created }: Job, onProgress?: (ratio: number) => void) {
  let log = "";
  const onLog = ({ message }: { message: string }) => (log += message + "\n");
  const onProg = ({ progress }: { progress: number }) => {
    // Durasi input kadang tak diketahui (webm dari MediaRecorder) → progress bisa NaN.
    if (Number.isFinite(progress)) onProgress?.(Math.min(1, Math.max(0, progress)));
  };
  ff.on("log", onLog);
  // Progres hanya untuk konversi; pemotongan berikutnya akan mengulang hitungan dari 0.
  ff.on("progress", onProg);
  try {
    await ff.createDir(dir);
    // WORKERFS membaca file langsung tanpa menyalin seluruhnya ke memori.
    await ff.mount("WORKERFS" as Parameters<FFmpeg["mount"]>[0], { files: [file] }, dir);
    const code = await ff.exec([
      "-hide_banner", "-i", `${dir}/${file.name}`, "-vn", "-map_metadata", "-1",
      "-ac", "1", "-ar", "16000", "-af", "silencedetect=noise=-35dB:d=0.5",
      "-c:a", "libopus", "-b:a", "32k", "-application", "voip", out,
    ]);
    created.push(out);
    if (code !== 0) throw new AudioError(`Konversi audio gagal: ${log.split("\n").filter(Boolean).slice(-3).join(" ")}`);
    return log;
  } finally {
    ff.off("log", onLog);
    ff.off("progress", onProg);
  }
}

/** Baca satu potongan; bila hasil dipecah, salin dulu bagiannya tanpa konversi ulang. */
async function readPiece(ff: FFmpeg, { id, out, created }: Job, i: number, [start, end]: Range, split: boolean) {
  if (!split) return (await ff.readFile(out)) as Uint8Array;
  const name = `c${id}_${i}.ogg`;
  await ff.exec(["-ss", start.toFixed(2), "-i", out, "-t", (end - start).toFixed(2), "-c", "copy", name]);
  created.push(name);
  return (await ff.readFile(name)) as Uint8Array;
}

async function readChunks(ff: FFmpeg, job: Job, log: string): Promise<ProcessedAudio> {
  const durationSec = parseLastTime(log);
  if (!durationSec) throw new AudioError("Durasi audio tidak terbaca");
  const silences = parseSilences(log);
  const speech = speechRegions(silences, durationSec);
  const plan = planChunks(durationSec, silences);

  const chunks: AudioChunk[] = [];
  for (const [i, [s, e]] of plan.entries()) {
    const data = await readPiece(ff, job, i, [s, e], plan.length > 1);
    chunks.push({
      blob: new Blob([data.slice()], { type: "audio/ogg" }),
      startSec: s,
      durationSec: e - s,
      speech: clipRanges(speech, s, e),
    });
  }
  return { durationSec, outBytes: chunks.reduce((n, c) => n + c.blob.size, 0), chunks };
}

async function cleanup(ff: FFmpeg, { dir, created }: Job) {
  for (const f of created) await ff.deleteFile(f).catch(() => undefined);
  await ff.unmount(dir).catch(() => undefined);
  await ff.deleteDir(dir).catch(() => undefined);
}

/**
 * Ubah audio apa pun menjadi Opus 16 kHz mono 32 kbps (format yang cukup untuk Whisper),
 * deteksi jeda hening dalam satu lintasan, lalu potong di jeda hening bila terlalu panjang.
 */
export function processAudio(file: File, onProgress?: (ratio: number) => void): Promise<ProcessedAudio> {
  return exclusive(async () => {
    const ff = await getFFmpeg();
    const job = newJob();
    try {
      const result = await readChunks(ff, job, await convert(ff, file, job, onProgress));
      onProgress?.(1);
      return result;
    } catch (e) {
      // wasm bisa mati (mis. kehabisan memori di HP), kecuali kesalahannya ada di isi audio.
      if (!(e instanceof AudioError)) discardFFmpeg(ff);
      throw e;
    } finally {
      await cleanup(ff, job);
    }
  });
}
