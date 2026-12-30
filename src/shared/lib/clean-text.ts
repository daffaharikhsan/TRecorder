/** Rapikan isian: NUL ditolak Postgres, dan emoji di batas panjang tidak boleh terpotong setengah. */
export function cleanText(s: string, max: number) {
  return s
    .replaceAll("\0", "")
    .trim()
    .slice(0, max)
    .replace(/[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g, "");
}
