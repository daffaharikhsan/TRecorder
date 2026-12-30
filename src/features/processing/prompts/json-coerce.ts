// Validasi bentuk JSON: model cadangan tidak dijamin mengikuti skema.
export const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
export const txt = (v: unknown) => (typeof v === "string" ? v : v == null ? "" : String(v));
export const obj = (v: unknown) => (v && typeof v === "object" ? (v as Record<string, unknown>) : {});
