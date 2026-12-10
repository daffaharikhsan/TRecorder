# TRecorder

Web pribadi untuk merekam/mengunggah audio rapat kerja lalu menghasilkan teks asli, transkrip berwaktu, teks rapi, notulen, dan terjemahan.

**Stack:** Next.js (App Router) + TypeScript + Tailwind + shadcn/ui · Neon Postgres + Drizzle · Vercel Blob · Groq (Whisper large-v3 + gpt-oss-120b) · ffmpeg.wasm di browser.

## Setup lokal

1. `npm install`
2. Salin `.env.example` ke `.env.local` lalu isi.
3. Terapkan skema ke database: `npx drizzle-kit migrate` (butuh `DATABASE_URL`).
4. `npm run dev` → http://localhost:3000

## Script

| Perintah | Fungsi |
|---|---|
| `npm run dev` | Server development |
| `npm run build` | Build produksi |
| `npm run typecheck` | Cek tipe TypeScript |
| `npm run db:generate` | Buat file migrasi dari `src/db/schema.ts` |
| `npm run db:migrate` | Terapkan migrasi ke database |
| `npm run db:studio` | Lihat isi database di browser |
