# TRecorder

Web pribadi untuk merekam atau mengunggah audio rapat kerja, lalu menghasilkan **teks asli, transkrip berwaktu, notulen, dan terjemahan Bahasa Indonesia** — termasuk rapat campuran Indonesia/Inggris/Mandarin. Bisa dipasang di iPhone sebagai PWA.

**Stack:** Next.js 16 + TypeScript + Tailwind · Neon Postgres + Drizzle · Vercel Blob (privat, sementara) · Groq (Whisper + gpt-oss / Qwen) · ffmpeg.wasm di browser · Vercel.

📖 **Dokumentasi lengkap:** [docs/DOKUMENTASI.md](docs/DOKUMENTASI.md) — fitur, arsitektur, alur pemrosesan, model AI & kuota, database, keamanan, PWA, pemecahan masalah.

## Mulai cepat

```bash
npm install                  # juga menyalin ffmpeg.wasm ke public/ffmpeg
cp .env.example .env.local   # isi DATABASE_URL, BLOB_READ_WRITE_TOKEN, GROQ_API_KEY, APP_PASSWORD, SESSION_SECRET
npm run db:migrate
npm run dev                  # http://localhost:3000
```

Deploy: push ke `main` → Vercel build otomatis. Langkah setup Vercel ada di [dokumentasi §12](docs/DOKUMENTASI.md#12-setup-lokal--deploy).

## Script

| Perintah | Fungsi |
|---|---|
| `npm run dev` / `build` | Development / build produksi |
| `npm run typecheck` · `lint` · `test` | Cek tipe · ESLint · unit test |
| `npm run scan` · `check` | Cari kebocoran data · semua pemeriksaan sekaligus |
| `npm run db:generate` / `db:migrate` / `db:studio` | Migrasi & lihat database |
| `node scripts/check-groq.mjs` | Uji model Groq & sisa kuota |
| `node scripts/make-icons.mjs` | Buat ulang ikon dari logo |
