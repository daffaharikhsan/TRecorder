import "server-only";
import type { Speaker } from "@/db/schema";
import { chatJson, chatText } from "./groq";
import { notesWordBudget, safeBrief, textCost } from "./llm-text";

/** Batas karakter input per panggilan (±4 karakter/token; batas Groq gratis 8K token/menit termasuk output). */
const BATCH_CHARS = { speakers: 5000, tidy: 6000, minutes: 7000, translate: 5000 } as const;

/** Ruang untuk teks transkrip per panggilan, dikurangi ukuran konteks & daftar istilah yang ikut dikirim. */
export function batchBudget(step: keyof typeof BATCH_CHARS, ctx: MeetingContext) {
  return Math.max(1500, BATCH_CHARS[step] - textCost(contextBlock(ctx, step === "speakers")));
}

export type MeetingContext = {
  context: string | null;
  /** Ringkasan konteks untuk langkah yang dikirim berulang per bagian; null = pakai konteks asli. */
  brief: string | null;
  glossary: string | null;
  glossaryGlobal: string[];
};

// Dibatasi agar satu permintaan (input + output) tetap di bawah batas 8K token/menit tier gratis.
const contextBlock = (c: MeetingContext, full = false) =>
  [
    c.context && `Konteks rapat dari pengguna (agenda/peserta):\n${(full ? null : c.brief) ?? c.context.slice(0, 2500)}`,
    (c.glossary || c.glossaryGlobal.length) &&
      `Ejaan istilah/nama yang benar: ${[c.glossary, ...c.glossaryGlobal].filter(Boolean).join(", ").slice(0, 1000)}`,
  ]
    .filter(Boolean)
    .join("\n\n");

const MARKERS = `Penanda dari sistem:
- "[kurang jelas]" = transkripsi otomatis ragu pada baris itu.
- "[tidak terdengar]" = ada suara tetapi tidak tertranskrip.
Jangan pernah menebak isi bagian yang tidak terdengar.`;

/** Ringkas konteks panjang sekali saja. null = tidak aman/tidak hemat, pakai konteks asli. */
export async function condenseContext(context: string): Promise<string | null> {
  const { value } = await chatText({
    system: `Ringkas konteks rapat berikut menjadi catatan padat (maksimal 120 kata) yang dipakai sebagai acuan saat menerjemahkan transkrip rapat itu.
- Salin PERSIS semua nama orang beserta jabatan/perusahaannya, nama produk/proyek, singkatan beserta kepanjangannya, istilah teknis, dan padanan istilah antarbahasa.
- Simpan topik dan tujuan rapat dalam 1-2 kalimat. Buang basa-basi dan pengulangan.
- Jangan menambah, menebak, atau menerjemahkan apa pun. Keluarkan HANYA catatannya.`,
    user: context,
    maxTokens: 1500,
  });
  return safeBrief(context, value);
}

/* ================= Perkiraan pembicara ================= */

const SPEAKER_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["roster", "lines"],
  properties: {
    roster: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["label", "name", "role", "notes"],
        properties: {
          label: { type: "string" },
          name: { type: "string" },
          role: { type: "string" },
          notes: { type: "string" },
        },
      },
    },
    lines: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["id", "speaker"],
        properties: { id: { type: "integer" }, speaker: { type: "string" } },
      },
    },
  },
};

export async function labelSpeakers(
  ctx: MeetingContext,
  lines: string[],
  roster: Speaker[],
  part: { i: number; n: number },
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
  const res = obj(raw);
  return {
    roster: arr(res.roster)
      .map(obj)
      .map((r) => ({ label: txt(r.label), name: txt(r.name) || null, role: txt(r.role) || null, notes: txt(r.notes) || null })),
    lines: arr(res.lines)
      .map(obj)
      .map((l) => ({ id: Number(l.id), speaker: txt(l.speaker) })),
    model,
  };
}

/* ================= Merapikan teks ================= */

export function tidyText(ctx: MeetingContext, lines: string[], part: { i: number; n: number }) {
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

/* ================= Notulen ================= */

export type Minutes = {
  judul: string;
  ringkasan: string;
  peserta: { label: string; nama: string; peran: string }[];
  topik: { judul: string; poin: string[] }[];
  keputusan: { teks: string; perlu_konfirmasi: boolean }[];
  action_items: { tugas: string; pic: string; tenggat: string; perlu_konfirmasi: boolean }[];
  pertanyaan_terbuka: string[];
};

const str = { type: "string" };
const MINUTES_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["judul", "ringkasan", "peserta", "topik", "keputusan", "action_items", "pertanyaan_terbuka"],
  properties: {
    judul: str,
    ringkasan: str,
    peserta: {
      type: "array",
      items: { type: "object", additionalProperties: false, required: ["label", "nama", "peran"], properties: { label: str, nama: str, peran: str } },
    },
    topik: {
      type: "array",
      items: { type: "object", additionalProperties: false, required: ["judul", "poin"], properties: { judul: str, poin: { type: "array", items: str } } },
    },
    keputusan: {
      type: "array",
      items: { type: "object", additionalProperties: false, required: ["teks", "perlu_konfirmasi"], properties: { teks: str, perlu_konfirmasi: { type: "boolean" } } },
    },
    action_items: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["tugas", "pic", "tenggat", "perlu_konfirmasi"],
        properties: { tugas: str, pic: str, tenggat: str, perlu_konfirmasi: { type: "boolean" } },
      },
    },
    pertanyaan_terbuka: { type: "array", items: str },
  },
};

/** Tahap "map" untuk rapat panjang: catatan ringkas per bagian. */
export function minutesNotes(ctx: MeetingContext, lang: string, lines: string[], part: { i: number; n: number }) {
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

/* ---- Validasi bentuk JSON (model cadangan tidak dijamin mengikuti skema) ---- */
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const txt = (v: unknown) => (typeof v === "string" ? v : v == null ? "" : String(v));
const obj = (v: unknown) => (v && typeof v === "object" ? (v as Record<string, unknown>) : {});

function normalizeMinutes(raw: unknown): Minutes {
  const m = obj(raw);
  const ringkasan = txt(m.ringkasan).trim();
  if (!ringkasan) throw new Error("Notulen dari model tidak lengkap");
  return {
    judul: txt(m.judul),
    ringkasan,
    peserta: arr(m.peserta).map(obj).map((p) => ({ label: txt(p.label), nama: txt(p.nama), peran: txt(p.peran) })),
    topik: arr(m.topik).map(obj).map((t) => ({ judul: txt(t.judul), poin: arr(t.poin).map(txt).filter(Boolean) })).filter((t) => t.judul),
    keputusan: arr(m.keputusan).map(obj).map((d) => ({ teks: txt(d.teks), perlu_konfirmasi: d.perlu_konfirmasi === true })).filter((d) => d.teks),
    action_items: arr(m.action_items)
      .map(obj)
      .map((a) => ({ tugas: txt(a.tugas), pic: txt(a.pic), tenggat: txt(a.tenggat), perlu_konfirmasi: a.perlu_konfirmasi === true }))
      .filter((a) => a.tugas),
    pertanyaan_terbuka: arr(m.pertanyaan_terbuka).map(txt).filter(Boolean),
  };
}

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

/* ================= Terjemahan ================= */

/**
 * Terjemahkan ke `lang`. fromRaw = sumber berupa baris transkrip mentah (tanpa langkah rapikan),
 * maka sekalian dirapikan jadi paragraf — meniru alur "rapikan + terjemahkan" sekali jalan.
 */
export function translateText(ctx: MeetingContext, lang: string, lines: string[], fromRaw = false) {
  const tidy = fromRaw
    ? `
- Sumber berupa baris transkrip mentah: gabungkan jadi paragraf yang logis (satu paragraf per giliran bicara atau perubahan topik), awali tiap paragraf dengan timestamp baris pertamanya [hh:mm:ss] dan nama pembicara bila ada, perbaiki tanda baca, buang kata pengisi & pengulangan gagap. Jangan meringkas atau membuang isi.
- Pisahkan paragraf dengan satu baris kosong.`
    : "\n- Pertahankan pembagian paragraf apa adanya.";
  return chatText({
    system: `Terjemahkan transkrip rapat kerja berikut secara natural ke bahasa ${lang}, seperti ditulis penutur asli.
Rapat bisa bercampur bahasa (Indonesia, Inggris, Mandarin). Terjemahkan SEMUA bagian ke ${lang}; bagian yang sudah berbahasa ${lang} cukup dirapikan tanpa mengubah makna.
Aturan:
- Pertahankan timestamp [hh:mm:ss] dan nama pembicara.
- Nama orang, perusahaan, produk, dan istilah teknis dari daftar istilah biarkan seperti aslinya.
- Penanda "[tidak terdengar]" tetap di posisinya. Bila bagian "[kurang jelas]" bermakna dari konteks, terjemahkan dan buang penandanya; bila tidak, ganti dengan "[tidak terdengar]". Jangan menebak.${tidy}
Keluarkan HANYA hasil terjemahan.`,
    user: `${contextBlock(ctx)}

Teks:
${lines.join(fromRaw ? "\n" : "\n\n")}`,
    maxTokens: 4000,
  });
}
