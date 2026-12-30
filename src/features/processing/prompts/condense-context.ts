import "server-only";
import { chatText } from "@/features/processing/ai/chat";
import { safeBrief } from "@/features/processing/text/safe-brief";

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
