// Zona waktu tetap agar render server (UTC) dan browser sama → tidak ada hydration mismatch.
const TIME_ZONE = "Asia/Jakarta";

/** "30 Des 2026, 14.05" (medium) atau "30 Desember 2026 pukul 14.05" (long). */
export const fmtDateTime = (date: Date, dateStyle: "medium" | "long" = "medium") =>
  new Intl.DateTimeFormat("id-ID", { dateStyle, timeStyle: "short", timeZone: TIME_ZONE }).format(date);

/** "30 DES, 14.05" untuk daftar riwayat. */
export const fmtShortDate = (date: Date) =>
  new Intl.DateTimeFormat("id-ID", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", timeZone: TIME_ZONE })
    .format(date)
    .toUpperCase();

/** "14.05" */
export const fmtClock = (ms: number) => new Intl.DateTimeFormat("id-ID", { timeStyle: "short", timeZone: TIME_ZONE }).format(ms);
