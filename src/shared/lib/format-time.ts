/** Detik → "hh:mm:ss" (atau "mm:ss"). */
export function fmtTime(sec: number, withHours = true) {
  const s = Math.max(0, Math.floor(sec));
  const p = (n: number) => String(n).padStart(2, "0");
  const hms = `${p(Math.floor(s / 3600))}:${p(Math.floor((s % 3600) / 60))}:${p(s % 60)}`;
  return withHours ? hms : hms.slice(3);
}
