// Pembaca log ffmpeg (murni).
import type { Range } from "../../../shared/lib/range.ts";

/** Ambil rentang hening dari log `silencedetect` ffmpeg. */
export function parseSilences(log: string): Range[] {
  const out: Range[] = [];
  let start: number | null = null;
  for (const line of log.split("\n")) {
    const s = line.match(/silence_start: (-?[\d.]+)/);
    if (s) {
      start = Math.max(0, Number(s[1]));
      continue;
    }
    const e = line.match(/silence_end: ([\d.]+)/);
    if (e && start !== null) {
      out.push([start, Number(e[1])]);
      start = null;
    }
  }
  return out;
}

/** Durasi dari baris `time=hh:mm:ss.xx` terakhir di log ffmpeg. */
export function parseLastTime(log: string): number | null {
  const all = [...log.matchAll(/time=(\d+):(\d+):([\d.]+)/g)];
  const m = all.at(-1);
  return m ? Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) : null;
}
