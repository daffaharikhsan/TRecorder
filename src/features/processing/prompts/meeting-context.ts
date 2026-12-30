export type MeetingContext = {
  context: string | null;
  /** Ringkasan konteks untuk langkah yang dikirim berulang per bagian; null = pakai konteks asli. */
  brief: string | null;
  glossary: string | null;
  glossaryGlobal: string[];
};

// Dibatasi agar satu permintaan (input + output) tetap di bawah batas 8K token/menit tier gratis.
export const contextBlock = (c: MeetingContext, full = false) =>
  [
    c.context && `Konteks rapat dari pengguna (agenda/peserta):\n${(full ? null : c.brief) ?? c.context.slice(0, 2500)}`,
    (c.glossary || c.glossaryGlobal.length) &&
      `Ejaan istilah/nama yang benar: ${[c.glossary, ...c.glossaryGlobal].filter(Boolean).join(", ").slice(0, 1000)}`,
  ]
    .filter(Boolean)
    .join("\n\n");

export const MARKERS = `Penanda dari sistem:
- "[kurang jelas]" = transkripsi otomatis ragu pada baris itu.
- "[tidak terdengar]" = ada suara tetapi tidak tertranskrip.
Jangan pernah menebak isi bagian yang tidak terdengar.`;
