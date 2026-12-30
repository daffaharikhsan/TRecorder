// Pembuat masukan acak berbenih tetap: hasilnya sama di setiap mesin, jadi kegagalan bisa diulang.
const PIECES = [
  "/", "\\", ".", "\t", "\n", "\0", "\u0001", "\u000b", "<script>", "&", "\"", "'", "$&", "|", "-", " ", ", ", ". ", "=", "→",
  "Budi", "Pak Wei", "OEE-2", "5%", "rapat kita", "[00:01:02]", "良率", "软件", "ソフト", "한국", "😀", "\ud83d", "A".repeat(50),
];

export function createRandom(seed: number) {
  let state = seed;
  const next = () => (state = (state * 48271) % 2147483647) / 2147483647;
  const int = (min: number, max: number) => min + Math.floor(next() * (max - min + 1));
  const pick = <T>(items: readonly T[]): T => items[int(0, items.length - 1)];
  const list = <T>(max: number, make: () => T): T[] => Array.from({ length: int(0, max) }, make);
  const text = (max: number, pieces: readonly string[] = PIECES) => list(max, () => pick(pieces)).join("");
  /** Rentang waktu acak di dalam [0, limit]. */
  const ranges = (max: number, limit: number) =>
    list(max, (): [number, number] => {
      const start = next() * limit;
      return [start, Math.min(limit, start + (next() * limit) / max)];
    });
  return { next, int, pick, list, text, ranges };
}

/** Jalankan pemeriksaan yang sama untuk ribuan masukan acak. */
export function repeat(times: number, check: (r: ReturnType<typeof createRandom>) => void, seed = 1) {
  const random = createRandom(seed);
  for (let i = 0; i < times; i++) check(random);
}
