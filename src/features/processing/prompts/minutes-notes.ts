import "server-only";
import { chatText } from "@/features/processing/ai/chat";
import { MARKERS, contextBlock, type MeetingContext } from "@/features/processing/prompts/meeting-context";
import type { Part } from "@/features/processing/prompts/part";
import { notesWordBudget } from "@/features/processing/text/notes-word-budget";

/** Tahap "map" untuk rapat panjang: catatan ringkas per bagian. */
export function minutesNotes(ctx: MeetingContext, lang: string, lines: string[], part: Part) {
  return chatText({
    system: `Buat catatan ringkas dari satu bagian transkrip rapat kerja, dalam bahasa ${lang}, maksimal ${notesWordBudget(part.n)} kata.
Isi: poin penting (sertakan angka, tanggal, nama), keputusan yang disepakati, tugas (siapa–apa–kapan), dan pertanyaan yang belum terjawab.
Tandai "(perlu konfirmasi)" bila sumbernya bertanda [kurang jelas] atau berdekatan dengan [tidak terdengar].
Jangan mengarang. Keluarkan HANYA catatan berupa butir.

${MARKERS}`,
    user: `${contextBlock(ctx)}

Bagian ${part.i + 1} dari ${part.n}:
${lines.join("\n")}`,
    maxTokens: 1500,
    tier: "light",
  });
}
