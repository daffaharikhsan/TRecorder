# TRecorder

Web pribadi untuk merekam/mengunggah audio rapat kerja lalu menghasilkan teks asli, transkrip berwaktu, teks rapi, notulen, dan terjemahan.

**Stack:** Next.js 16 (App Router, Cache Components) + TypeScript + Tailwind + shadcn/ui · Neon Postgres + Drizzle · Vercel Blob (privat) · Groq (Whisper large-v3 + gpt-oss-120b) · ffmpeg.wasm di browser.

## Alur

1. **Browser** mengubah audio (unggahan atau rekaman per 10 menit) menjadi Opus 16 kHz mono 32 kbps dengan ffmpeg.wasm, mendeteksi jeda hening, dan memotong per ≤30 menit di jeda hening.
2. Potongan diunggah langsung ke **Vercel Blob** (privat) lalu dicatat di database.
3. Halaman rapat memanggil `POST /api/meetings/:id/step` berulang; tiap panggilan mentranskrip **satu** potongan dengan Whisper (Groq), menandai segmen *kurang jelas* / *tidak terdengar*, lalu menyimpan hasilnya. Progres ada di database → bisa dilanjutkan dari perangkat mana pun.
4. Setelah semua potongan selesai, audio dihapus dari Blob.

## Setup

1. `npm install` (otomatis menyalin ffmpeg.wasm ke `public/ffmpeg`).
2. Salin `.env.example` → `.env.local`, isi:
   - `DATABASE_URL` — Neon Postgres
   - `BLOB_READ_WRITE_TOKEN` — Vercel Blob store
   - `GROQ_API_KEY`
   - `APP_PASSWORD`, `SESSION_SECRET` (≥32 karakter acak)
3. Terapkan skema: `npm run db:migrate`
4. `npm run dev` → http://localhost:3000

### Deploy ke Vercel

1. Import repo GitHub di Vercel.
2. **Storage** → tambahkan **Neon** dan **Blob** ke proyek (env `DATABASE_URL` & `BLOB_READ_WRITE_TOKEN` terisi otomatis).
3. Tambahkan env `GROQ_API_KEY`, `APP_PASSWORD`, `SESSION_SECRET`.
4. Jalankan migrasi sekali dari lokal dengan `DATABASE_URL` produksi: `npm run db:migrate`.

## Script

| Perintah | Fungsi |
|---|---|
| `npm run dev` | Server development |
| `npm run build` | Build produksi |
| `npm run typecheck` | Generate tipe rute + cek TypeScript |
| `npm test` | Unit test logika (pemotongan audio, penanda transkrip) |
| `npm run db:generate` | Buat migrasi dari `src/db/schema.ts` |
| `npm run db:migrate` | Terapkan migrasi ke database |
| `npm run db:studio` | Lihat isi database |
