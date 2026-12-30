import { fmtClock } from "@/shared/lib/format-date";

/** Hasil satu unit kerja, dibaca workflow untuk menentukan langkah berikutnya. */
export type StepResult =
  | { state: "uploading" }
  | { state: "working"; warning?: string }
  | { state: "busy" }
  | { state: "wait"; waitSec: number }
  | { state: "done" }
  | { state: "error"; error: string };

/** Ditampilkan di halaman rapat selama workflow tidur menunggu kuota. */
export const waitDetail = (waitSec: number) => `Menunggu kuota Groq · lanjut ±${fmtClock(Date.now() + waitSec * 1000)} WIB`;
