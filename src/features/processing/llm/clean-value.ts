/** Model menulis "-" untuk nilai yang tidak diketahui → null. */
export const cleanValue = (v: string) => (v && v.trim() !== "-" ? v.trim() : null);
