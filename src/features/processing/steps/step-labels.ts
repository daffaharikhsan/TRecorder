/** Nama langkah yang ditampilkan ke pengguna. */
const STEP_LABELS: Record<string, string> = {
  convert: "Konversi & unggah",
  transcribe: "Transkripsi",
  speakers: "Perkiraan pembicara",
  tidy: "Rapikan teks",
  minutes: "Notulen",
  translate: "Terjemahan",
  cleanup: "Hapus audio",
};

export const stepLabel = (step: string) => STEP_LABELS[step] ?? step;
