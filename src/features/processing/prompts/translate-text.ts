import "server-only";
import { chatText } from "@/features/processing/ai/chat";
import { contextBlock, type MeetingContext } from "@/features/processing/prompts/meeting-context";

const TIDY_RULES = `
- Sumber berupa baris transkrip mentah: gabungkan jadi paragraf yang logis (satu paragraf per giliran bicara atau perubahan topik), awali tiap paragraf dengan timestamp baris pertamanya [hh:mm:ss] dan nama pembicara bila ada, perbaiki tanda baca, buang kata pengisi & pengulangan gagap. Jangan meringkas atau membuang isi.
- Pisahkan paragraf dengan satu baris kosong.`;
const KEEP_PARAGRAPHS_RULE = "\n- Pertahankan pembagian paragraf apa adanya.";

/**
 * Terjemahkan ke `lang`. fromRaw = sumber berupa baris transkrip mentah (tanpa langkah rapikan),
 * maka sekalian dirapikan jadi paragraf — meniru alur "rapikan + terjemahkan" sekali jalan.
 */
export function translateText(ctx: MeetingContext, lang: string, lines: string[], fromRaw = false) {
  return chatText({
    system: `Terjemahkan transkrip rapat kerja berikut secara natural ke bahasa ${lang}, seperti ditulis penutur asli.
Rapat bisa bercampur bahasa (Indonesia, Inggris, Mandarin). Terjemahkan SEMUA bagian ke ${lang}; bagian yang sudah berbahasa ${lang} cukup dirapikan tanpa mengubah makna.
Aturan:
- Pertahankan timestamp [hh:mm:ss] dan nama pembicara.
- Nama orang, perusahaan, produk, dan istilah teknis dari daftar istilah biarkan seperti aslinya.
- Penanda "[tidak terdengar]" tetap di posisinya. Bila bagian "[kurang jelas]" bermakna dari konteks, terjemahkan dan buang penandanya; bila tidak, ganti dengan "[tidak terdengar]". Jangan menebak.${fromRaw ? TIDY_RULES : KEEP_PARAGRAPHS_RULE}
Keluarkan HANYA hasil terjemahan.`,
    user: `${contextBlock(ctx)}

Teks:
${lines.join(fromRaw ? "\n" : "\n\n")}`,
    maxTokens: 4000,
  });
}
