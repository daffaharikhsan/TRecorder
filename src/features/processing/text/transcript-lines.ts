import { fmtTime } from "../../../shared/lib/format-time.ts";

export type SegLike = {
  id: number;
  startSec: number;
  text: string;
  flag: "ok" | "unclear" | "inaudible";
  speakerLabel: string | null;
};

/** Nama tampilan pembicara: nama dari daftar peserta, atau label "P1" bila belum diketahui. */
function speakerName(label: string | null, names: Record<string, string>) {
  if (!label) return null;
  return names[label] || label;
}

/** "[00:01:02] Budi: teks [kurang jelas]" — format yang dipakai untuk merapikan, notulen, & ekspor. */
export function transcriptLines(segs: SegLike[], names: Record<string, string> = {}) {
  return segs.map((s) => {
    const ts = `[${fmtTime(s.startSec)}]`;
    if (s.flag === "inaudible") return `${ts} [tidak terdengar]`;
    const who = speakerName(s.speakerLabel, names);
    return `${ts} ${who ? `${who}: ` : ""}${s.text}${s.flag === "unclear" ? " [kurang jelas]" : ""}`;
  });
}
