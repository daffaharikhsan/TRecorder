/** Panjang catatan per bagian agar gabungan seluruh catatan tetap muat untuk satu panggilan akhir. */
export const notesWordBudget = (parts: number) => Math.max(60, Math.min(200, Math.floor(1300 / Math.max(1, parts))));
