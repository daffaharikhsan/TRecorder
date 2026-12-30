import "server-only";
import type { Speaker } from "@/db/schema";
import { chatJson } from "@/features/processing/ai/chat";
import { arr, obj, txt } from "@/features/processing/prompts/json-coerce";
import { contextBlock, type MeetingContext } from "@/features/processing/prompts/meeting-context";
import type { Part } from "@/features/processing/prompts/part";
import { SPEAKER_SCHEMA } from "@/features/processing/prompts/speaker-schema";

function normalizeLabels(raw: unknown) {
  const res = obj(raw);
  return {
    roster: arr(res.roster)
      .map(obj)
      .map((r) => ({ label: txt(r.label), name: txt(r.name) || null, role: txt(r.role) || null, notes: txt(r.notes) || null })),
    lines: arr(res.lines)
      .map(obj)
      .map((l) => ({ id: Number(l.id), speaker: txt(l.speaker) })),
  };
}

export async function labelSpeakers(
  ctx: MeetingContext,
  lines: string[],
  roster: Speaker[],
  part: Part,
) {
  const { value: raw, model } = await chatJson<unknown>(
    {
      system: `Anda menganalisis transkrip rapat kerja hasil speech-to-text yang TIDAK memiliki informasi pembicara.
Perkirakan siapa yang berbicara di setiap baris dari pola percakapan: tanya-jawab, sapaan nama ("silakan Pak Budi"), perkenalan peran, gaya memimpin rapat, dan kelanjutan kalimat.

Aturan:
- Pakai label P1, P2, P3, … Label pembicara yang sudah ada di "Daftar pembicara sejauh ini" WAJIB dipakai ulang secara konsisten.
- Setiap id baris yang diberikan harus muncul tepat satu kali di "lines".
- Baris pendek/ambigu ("iya", "oke"): pilih pembicara yang paling masuk akal dari konteks sekitar.
- "roster" = daftar pembicara LENGKAP (lama + baru). "name" hanya diisi bila nama jelas disebut atau cocok dengan daftar peserta; "role" bila tersirat; selain itu string kosong. "notes" = ciri singkat (≤12 kata) agar konsisten di bagian berikutnya.
- Jangan mengarang nama.`,
      user: `${contextBlock(ctx, true)}

Daftar pembicara sejauh ini: ${JSON.stringify(roster)}

Transkrip bagian ${part.i + 1} dari ${part.n} (format "id|teks"):
${lines.join("\n")}`,
      maxTokens: 3500,
      tier: "light",
    },
    "speaker_labels",
    SPEAKER_SCHEMA,
  );
  return { ...normalizeLabels(raw), model };
}
