// Logika murni (tanpa DOM) untuk memotong audio & memetakan bagian bersuara.

export type Range = [start: number, end: number];

/** Batas aman per potongan: Opus 32 kbps × 30 menit ≈ 7 MB (jauh di bawah batas Groq 25 MB). */
export const MAX_CHUNK_SEC = 30 * 60;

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

/** Kebalikan dari rentang hening = bagian yang ada suaranya. */
export function speechRegions(silences: Range[], duration: number): Range[] {
  const out: Range[] = [];
  let pos = 0;
  for (const [s, e] of [...silences].sort((a, b) => a[0] - b[0])) {
    if (s > pos) out.push([pos, Math.min(s, duration)]);
    pos = Math.max(pos, e);
  }
  if (pos < duration) out.push([pos, duration]);
  return out.filter(([s, e]) => e - s > 0.05);
}

/**
 * Bagi durasi menjadi potongan ≤ maxLen, memotong di tengah jeda hening terakhir
 * sebelum batas (dalam jendela `search` detik) agar kata tidak terpotong.
 */
export function planChunks(duration: number, silences: Range[], maxLen = MAX_CHUNK_SEC, search = 120): Range[] {
  const mids = silences.map(([s, e]) => (s + e) / 2);
  const cuts: number[] = [];
  let pos = 0;
  while (duration - pos > maxLen) {
    const target = pos + maxLen;
    const cand = mids.filter((t) => t > target - search && t <= target);
    const cut = cand.length ? cand[cand.length - 1] : target;
    cuts.push(cut);
    pos = cut;
  }
  const b = [0, ...cuts, duration];
  return b.slice(0, -1).map((s, i) => [s, b[i + 1]]);
}

/** Potong daftar rentang ke dalam jendela [from, to) dan geser agar relatif terhadap `from`. */
export function clipRanges(ranges: Range[], from: number, to: number): Range[] {
  return ranges
    .map(([s, e]): Range => [Math.max(s, from) - from, Math.min(e, to) - from])
    .filter(([s, e]) => e - s > 0.05);
}
