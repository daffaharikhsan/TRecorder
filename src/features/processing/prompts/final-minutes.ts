import "server-only";
import type { Speaker } from "@/db/schema";
import { chatJson } from "@/features/processing/ai/chat";
import { MARKERS, contextBlock, type MeetingContext } from "@/features/processing/prompts/meeting-context";
import { MINUTES_SCHEMA } from "@/features/processing/prompts/minutes-schema";
import { normalizeMinutes } from "@/features/processing/prompts/normalize-minutes";

export async function finalMinutes(ctx: MeetingContext, lang: string, material: string, roster: Speaker[], fromNotes: boolean) {
  const out = await chatJson<unknown>(
    {
      system: `Susun notulen rapat kerja yang akurat dalam bahasa ${lang}.

Aturan:
- "judul": judul rapat singkat (≤8 kata) sesuai isi.
- "ringkasan": 3–6 kalimat inti rapat.
- "peserta": orang yang terlibat beserta peran yang tersirat. "label" = label pembicara (P1, P2, …) bila diketahui, selain itu string kosong. Isi "nama"/"peran" dengan "-" bila tidak diketahui. Jangan mengarang nama.
- "topik": pokok bahasan berurutan; tiap topik berisi poin penting (angka, tanggal, nama bila disebut).
- "keputusan": hanya yang benar-benar disepakati.
- "action_items": tugas konkret; "pic" = penanggung jawab, "tenggat" = batas waktu; isi "-" bila tidak disebut.
- "perlu_konfirmasi" = true bila sumbernya bertanda [kurang jelas], dekat [tidak terdengar], atau ditandai "(perlu konfirmasi)".
- "pertanyaan_terbuka": hal yang belum terjawab / perlu tindak lanjut.

${MARKERS}`,
      user: `${contextBlock(ctx, true)}

Daftar pembicara (perkiraan): ${JSON.stringify(roster)}

${fromNotes ? "Catatan per bagian rapat" : "Transkrip rapat"}:
${material}`,
      maxTokens: 3500,
    },
    "minutes",
    MINUTES_SCHEMA,
  );
  return { value: normalizeMinutes(out.value), model: out.model };
}
