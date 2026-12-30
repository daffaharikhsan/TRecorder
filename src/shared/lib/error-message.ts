/** Galat query Drizzle memuat SQL + parameternya, yaitu isi rapat. */
const isQueryError = (e: Error) => e.message.startsWith("Failed query:");

/** Pesan galat yang aman ditampilkan & disimpan (tanpa isi rapat). */
export function errMsg(e: unknown): string {
  if (!(e instanceof Error)) return String(e);
  if (!isQueryError(e)) return e.message;
  return e.cause instanceof Error ? `Gangguan database: ${e.cause.message}` : "Gangguan database";
}

/** Bentuk galat untuk log server: lengkap, kecuali galat query (agar isi rapat tidak masuk log). */
export const loggable = (e: unknown) => (e instanceof Error && isQueryError(e) ? errMsg(e) : e);
