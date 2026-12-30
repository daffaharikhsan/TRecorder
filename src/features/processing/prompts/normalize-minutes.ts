import { arr, obj, txt } from "@/features/processing/prompts/json-coerce";
import type { Minutes } from "@/features/processing/prompts/minutes-schema";

export function normalizeMinutes(raw: unknown): Minutes {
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
