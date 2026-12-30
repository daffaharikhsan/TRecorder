import { textCost } from "./text-cost.ts";

/** Kelompokkan baris menjadi batch ≤ maxChars (menjaga input LLM di bawah batas token/menit Groq). */
export function batchLines(lines: string[], maxChars: number): string[][] {
  const batches: string[][] = [];
  let cur: string[] = [];
  let n = 0;
  for (const line of lines) {
    const cost = textCost(line) + 1;
    if (cur.length && n + cost > maxChars) {
      batches.push(cur);
      cur = [];
      n = 0;
    }
    cur.push(line);
    n += cost;
  }
  if (cur.length) batches.push(cur);
  return batches;
}
