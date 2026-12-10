// Konversi & pemotongan audio di browser dengan ffmpeg.wasm (hanya dipakai di client).
import type { FFmpeg } from "@ffmpeg/ffmpeg";
import { clipRanges, parseLastTime, parseSilences, planChunks, speechRegions, type Range } from "./plan";

export type AudioChunk = { blob: Blob; startSec: number; durationSec: number; speech: Range[] };
type ProcessedAudio = { durationSec: number; outBytes: number; chunks: AudioChunk[] };

/** Kesalahan isi audio (bukan ffmpeg rusak) — instance ffmpeg tetap bisa dipakai. */
class AudioError extends Error {}

let loading: Promise<FFmpeg> | null = null;
function getFFmpeg() {
  loading ??= (async () => {
    const url = (p: string) => new URL(`/ffmpeg/${p}`, location.origin).href;
    // Dimuat saat runtime dari /ffmpeg (disalin oleh scripts/copy-ffmpeg.mjs), tidak lewat bundler:
    // worker ffmpeg.wasm tidak bisa di-bundle oleh Turbopack.
    const mod: typeof import("@ffmpeg/ffmpeg") = await import(/* webpackIgnore: true */ /* turbopackIgnore: true */ url("index.js"));
    const ff = new mod.FFmpeg();
    await ff.load({ coreURL: url("ffmpeg-core.js"), wasmURL: url("ffmpeg-core.wasm") });
    return ff;
  })().catch((e) => {
    loading = null;
    throw e;
  });
  return loading;
}

// ffmpeg.wasm hanya bisa menjalankan satu perintah sekaligus.
let queue: Promise<unknown> = Promise.resolve();
function exclusive<T>(fn: () => Promise<T>): Promise<T> {
  const run = queue.then(fn, fn);
  queue = run.catch(() => undefined);
  return run;
}

let seq = 0;

/**
 * Ubah audio apa pun menjadi Opus 16 kHz mono 32 kbps (format yang cukup untuk Whisper),
 * deteksi jeda hening dalam satu lintasan, lalu potong di jeda hening bila terlalu panjang.
 */
export function processAudio(file: File, onProgress?: (ratio: number) => void): Promise<ProcessedAudio> {
  return exclusive(async () => {
    const ff = await getFFmpeg();
    const id = ++seq;
    const dir = `/in${id}`;
    const out = `out${id}.ogg`;
    let log = "";
    const onLog = ({ message }: { message: string }) => (log += message + "\n");
    const onProg = ({ progress }: { progress: number }) => {
      // Durasi input kadang tak diketahui (webm dari MediaRecorder) → progress bisa NaN.
      if (Number.isFinite(progress)) onProgress?.(Math.min(1, Math.max(0, progress)));
    };
    ff.on("log", onLog);
    ff.on("progress", onProg);
    const created: string[] = [];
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

      const durationSec = parseLastTime(log);
      if (!durationSec) throw new AudioError("Durasi audio tidak terbaca");
      const silences = parseSilences(log);
      const speech = speechRegions(silences, durationSec);
      const plan = planChunks(durationSec, silences);

      // Progres hanya untuk konversi; pemotongan berikutnya akan mengulang hitungan dari 0.
      ff.off("progress", onProg);
      const chunks: AudioChunk[] = [];
      let outBytes = 0;
      for (const [i, [s, e]] of plan.entries()) {
        let name = out;
        if (plan.length > 1) {
          name = `c${id}_${i}.ogg`;
          await ff.exec(["-ss", s.toFixed(2), "-i", out, "-t", (e - s).toFixed(2), "-c", "copy", name]);
          created.push(name);
        }
        const data = (await ff.readFile(name)) as Uint8Array;
        outBytes += data.byteLength;
        chunks.push({
          blob: new Blob([data.slice()], { type: "audio/ogg" }),
          startSec: s,
          durationSec: e - s,
          speech: clipRanges(speech, s, e),
        });
      }
      onProgress?.(1);
      return { durationSec, outBytes, chunks };
    } catch (e) {
      // wasm bisa mati (mis. kehabisan memori di HP); buang instance agar percobaan berikutnya memuat ulang.
      if (!(e instanceof AudioError)) {
        try {
          ff.terminate();
        } catch {}
        loading = null;
      }
      throw e;
    } finally {
      ff.off("log", onLog);
      ff.off("progress", onProg);
      for (const f of created) await ff.deleteFile(f).catch(() => undefined);
      await ff.unmount(dir).catch(() => undefined);
      await ff.deleteDir(dir).catch(() => undefined);
    }
  });
}
