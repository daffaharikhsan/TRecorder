/** Aksara Mandarin/Jepang/Korea. */
const CJK = /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/;
export const hasCjk = (s: string | null | undefined) => CJK.test(s ?? "");
