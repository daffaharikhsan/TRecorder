// Pemuat ffmpeg.wasm di browser: satu instance, satu perintah sekaligus.
import type { FFmpeg } from "@ffmpeg/ffmpeg";

let loading: Promise<FFmpeg> | null = null;

async function load() {
  const url = (p: string) => new URL(`/ffmpeg/${p}`, location.origin).href;
  // Dimuat saat runtime dari /ffmpeg (disalin oleh scripts/copy-ffmpeg.mjs), tidak lewat bundler:
  // worker ffmpeg.wasm tidak bisa di-bundle oleh Turbopack.
  const mod: typeof import("@ffmpeg/ffmpeg") = await import(/* webpackIgnore: true */ /* turbopackIgnore: true */ url("index.js"));
  const ff = new mod.FFmpeg();
  await ff.load({ coreURL: url("ffmpeg-core.js"), wasmURL: url("ffmpeg-core.wasm") });
  return ff;
}

export function getFFmpeg() {
  loading ??= load().catch((e) => {
    loading = null;
    throw e;
  });
  return loading;
}

/** Buang instance yang rusak agar percobaan berikutnya memuat ulang. */
export function discardFFmpeg(ff: FFmpeg) {
  try {
    ff.terminate();
  } catch {}
  loading = null;
}

// ffmpeg.wasm hanya bisa menjalankan satu perintah sekaligus.
let queue: Promise<unknown> = Promise.resolve();
/** Antrekan pekerjaan ffmpeg. */
export function exclusive<T>(fn: () => Promise<T>): Promise<T> {
  const run = queue.then(fn, fn);
  queue = run.catch(() => undefined);
  return run;
}
