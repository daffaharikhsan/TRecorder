/** Nama, singkatan, angka/kode, dan aksara CJK: hal yang tidak boleh hilang saat konteks diringkas. */
export function keyTerms(text: string): string[] {
  const found = text.match(
    /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]+|(?<=\b(?:pak|bu|bapak|ibu|mas|mbak|mr|mrs|ms)\.? )\p{L}+|[\p{L}\p{N}][\p{L}\p{N}.&/@_:%-]*/giu,
  );
  const honorific = new Set(
    [...text.matchAll(/\b(?:pak|bu|bapak|ibu|mas|mbak|mr|mrs|ms)\.? (\p{L}+)/giu)].map((m) => m[1]),
  );
  const terms = (found ?? [])
    .map((t) => t.replace(/[.:/&%-]+$/, (end) => (end.startsWith("%") ? "%" : "")))
    .filter((t) => t && (honorific.has(t) || /[\p{Lu}\p{N}\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/u.test(t)));
  return [...new Set(terms)];
}
