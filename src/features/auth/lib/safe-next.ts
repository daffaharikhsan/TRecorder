/**
 * Hanya izinkan path di situs ini. Browser membaca "//evil.com" sebagai situs lain, termasuk yang
 * baru muncul setelah path dinormalkan ("/\evil.com", "/.//evil.com").
 */
export function safeNext(next: string) {
  try {
    const base = "http://x.local";
    const url = new URL(next, base);
    if (url.origin !== base || !next.startsWith("/")) return "/";
    return url.pathname.replace(/^\/+/, "/") + url.search;
  } catch {
    return "/";
  }
}
