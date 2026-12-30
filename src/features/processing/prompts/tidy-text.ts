import "server-only";
import { chatText } from "@/features/processing/ai/chat";
import { MARKERS, contextBlock, type MeetingContext } from "@/features/processing/prompts/meeting-context";
import type { Part } from "@/features/processing/prompts/part";

export function tidyText(ctx: MeetingContext, lines: string[], part: Part) {
  return chatText({
    system: `Anda menyunting transkrip rapat kerja hasil speech-to-text otomatis.

Aturan:
- Gabungkan baris menjadi paragraf yang logis; satu paragraf per giliran bicara atau perubahan topik.
- Awali setiap paragraf dengan timestamp baris pertamanya, persis format [hh:mm:ss].
- Bila baris memiliki nama/label pembicara ("Budi:"), tulis nama itu setelah timestamp, mis. "[00:01:02] Budi: …".
- Perbaiki tanda baca, kapitalisasi, dan salah dengar yang jelas (pakai daftar istilah).
- Hapus kata pengisi ("eee", "hmm", "apa namanya") dan pengulangan gagap.
- JANGAN meringkas, menambah, atau membuang isi. Pertahankan bahasa aslinya: rapat bisa campuran Indonesia, Inggris, dan Mandarin — biarkan tiap bagian dalam bahasa yang diucapkan, jangan diterjemahkan. Mandarin tetap memakai aksara yang dipakai di transkrip.
- Pertahankan "[tidak terdengar]" di posisinya. Bagian "[kurang jelas]" boleh diperbaiki bila maknanya jelas dari konteks; bila tidak, ganti bagian yang tak bermakna dengan "[tidak terdengar]".
- Pisahkan paragraf dengan satu baris kosong. Keluarkan HANYA teks hasil.

${MARKERS}`,
    user: `${contextBlock(ctx)}

Transkrip bagian ${part.i + 1} dari ${part.n}:
${lines.join("\n")}`,
    maxTokens: 4000,
  });
}
