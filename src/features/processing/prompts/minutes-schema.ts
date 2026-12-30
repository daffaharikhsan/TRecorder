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
export const MINUTES_SCHEMA = {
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
