// starting = minta izin mikrofon & buat rapat; review = rekaman selesai tapi ada bagian gagal terunggah.
export type Phase = "idle" | "starting" | "recording" | "finishing" | "review" | "processing";
