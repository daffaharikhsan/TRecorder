# Dokumentasi TRecorder

Web pribadi (satu pengguna) untuk merekam atau mengunggah audio rapat kerja, lalu menghasilkan transkrip, notulen, dan terjemahan Bahasa Indonesia. Dipakai dari laptop dan iPhone (bisa dipasang ke layar utama sebagai PWA).

Alamat produksi: **t-recorder.vercel.app**

---

## Daftar isi

1. [Fitur](#1-fitur)
2. [Cara pakai](#2-cara-pakai)
3. [Arsitektur](#3-arsitektur)
4. [Alur pemrosesan](#4-alur-pemrosesan)
5. [Model AI & kuota Groq](#5-model-ai--kuota-groq)
6. [Bahasa campuran & Mandarin](#6-bahasa-campuran--mandarin)
7. [Penanda kualitas](#7-penanda-kualitas)
8. [Database](#8-database)
9. [Struktur kode](#9-struktur-kode)
10. [Keamanan & privasi](#10-keamanan--privasi)
11. [PWA (iPhone)](#11-pwa-iphone)
12. [Setup lokal & deploy](#12-setup-lokal--deploy)
13. [Batasan & pemecahan masalah](#13-batasan--pemecahan-masalah)

---

## 1. Fitur

| Fitur | Keterangan |
|---|---|
| **Rekam** | Mikrofon, opsional + audio tab (meeting online, hanya di laptop). Rekaman dipecah tiap 10 menit dan langsung diunggah, jadi aman bila browser tertutup. Bisa jeda/lanjut. Layar dijaga tetap menyala. |
| **Unggah** | File audio/video apa pun yang bisa dibaca browser (mp3, m4a, wav, mp4, ogg, webm, …), ukuran besar didukung. |
| **Teks asli** | Keluaran Whisper persis apa adanya, tanpa timestamp/penanda, salin satu klik. |
| **Transkrip** | Per segmen dengan timestamp, pencarian, penanda *kurang jelas* / *tidak terdengar*, nama pembicara (bila diaktifkan). |
| **Terjemahan** | Bacaan utama: seluruh rapat dirapikan **sekaligus** diterjemahkan ke Bahasa Indonesia (atau bahasa lain). |
| **Notulen** | Ringkasan, pembahasan per topik, keputusan, action item (bisa dicentang), peserta & peran (perkiraan), pertanyaan terbuka. Bagian yang meragukan diberi tag *Perlu konfirmasi*. |
| **Teks rapi** | Paragraf & tanda baca dirapikan dalam **bahasa aslinya** (opsional). |
| **Label pembicara** | Perkiraan siapa bicara per baris, ditebak dari isi percakapan (bukan suara). Default **mati**. |
| **Unduh** | Word (.docx), Markdown, TXT, SRT. |
| **Proses ulang** | Jalankan ulang notulen/terjemahan/teks rapi/label pembicara dengan konteks atau bahasa lain, memakai transkrip yang sudah ada. |
| **Riwayat** | Daftar rapat di sidebar dengan pencarian judul. |

Pilihan default rapat baru: bahasa **AUTO**, model **Whisper large-v3**, **Notulen (ID)** + **Terjemahkan → Indonesia** menyala; Rapikan teks & Label pembicara mati.

---

## 2. Cara pakai

1. Buka aplikasi → login dengan password.
2. Di halaman **Rapat baru**:
   - Isi judul (opsional — bila kosong, judul dibuat otomatis dari isi notulen).
   - **Konteks rapat** (opsional tapi sangat membantu): agenda, nama peserta & jabatan.
   - **Istilah khusus**: nama orang/produk/singkatan agar ejaannya benar.
   - Pilih opsi hasil.
3. **Rekam** atau **Unggah** file.
4. Halaman rapat menampilkan progres. **Tab boleh ditutup** — setelah unggahan selesai, proses berjalan di server sampai tuntas.
5. Bila muncul "Menunggu kuota Groq", biarkan saja; perkiraan jam lanjut ditampilkan dan proses lanjut sendiri.
6. Selesai → baca tab **Notulen** dan **Terjemahan**; unduh via tombol **Unduh**.

Tips:
- Rapat berdua: tidak perlu label pembicara.
- Bila hasil notulen kurang pas, isi konteks/istilah lalu **Proses ulang** hanya Notulen.

---

## 3. Arsitektur

```
Browser (laptop / iPhone PWA)
 ├─ ffmpeg.wasm: konversi → Opus 16 kHz mono, deteksi jeda hening, potong
 ├─ upload langsung ──────────────► Vercel Blob (privat, sementara)
 ├─ server actions (buat rapat, daftar potongan, proses ulang, …)
 └─ pantau progres (POST /api/meetings/:id/process = pastikan proses hidup)
                              │ finalizeUpload / proses ulang
                              ▼
                   Vercel Workflow → Functions (Next.js, region sin1)
                    ├─ Groq Whisper (transkripsi)
                    ├─ Groq LLM (label, notulen, terjemahan, rapikan)
                    └─ Neon Postgres (Drizzle) ← semua hasil & progres
```

| Lapisan | Teknologi |
|---|---|
| Framework | Next.js 16 (App Router, Cache Components, `proxy.ts`), React 19, TypeScript |
| UI | Tailwind CSS 4, komponen sendiri bergaya dot-matrix (`src/shared/ui/`), ikon lucide, notifikasi sonner |
| Database | Neon Postgres (Singapura) + Drizzle ORM (driver `neon-http`) |
| Penyimpanan audio | Vercel Blob privat — **dihapus begitu transkripsi selesai** |
| AI | Groq: Whisper large-v3 / large-v3-turbo; LLM gpt-oss-120b, gpt-oss-20b, qwen3.8-27b |
| Audio di browser | ffmpeg.wasm (dimuat dari `/ffmpeg`, disalin saat `npm install`) |
| Hosting | Vercel Hobby, fungsi di `sin1` (`vercel.json`) |

**Bagaimana proses berjalan tanpa browser?** Fungsi Vercel dibatasi 300 detik dan body request 4,5 MB. Jadi audio diunggah langsung ke Blob, lalu satu **Vercel Workflow** per rapat (`src/features/processing/workflow/process-meeting.ts`) memanggil `runStep` berulang; tiap panggilan hanya mengerjakan **satu unit kecil** (satu potongan audio atau satu bagian teks). Saat kuota Groq habis, workflow tidur tanpa memakai fungsi, lalu lanjut sendiri. Progres disimpan di database. Token `meeting:{id}` menjamin hanya satu workflow per rapat. Jatah Vercel Hobby (50.000 event/bulan) jauh di atas kebutuhan: ±3 event per unit kerja, +2 tiap kali menunggu.

---

## 4. Alur pemrosesan

### 4.1 Di browser

1. **Unggah file:** ffmpeg.wasm membaca file (tanpa menyalin ke memori), mengubah ke Opus 16 kHz mono 32 kbps, sambil mendeteksi jeda hening (`silencedetect -35 dB, 0,5 dtk`). Audio dipotong per ≤30 menit **di jeda hening** agar kalimat tidak terpotong.
2. **Rekam:** izin mikrofon diminta dulu, baru rapat dibuat (izin ditolak tidak meninggalkan rapat kosong). MediaRecorder berputar tiap 10 menit (rekaman baru dimulai sebelum yang lama dihentikan agar tak ada celah). Tiap potongan langsung dikonversi & diunggah. Mode mikrofon saja merekam langsung dari mikrofon (lebih tahan interupsi di iPhone); audio tab dicampur lewat AudioContext. Waktu dihitung dari jam, bukan hitungan detik, agar tetap akurat saat tab di latar.
   - Potongan yang gagal diunggah dicoba ulang otomatis saat **Stop**. Bila masih gagal, halaman tidak berpindah: ada tombol **Coba unggah lagi**, link unduh cadangan, dan **Proses tanpa bagian ini**.
   - Pindah halaman di dalam aplikasi saat merekam meminta konfirmasi; bila dilanjutkan, rekaman dihentikan dan bagian yang sudah tersimpan tetap diproses.
3. Tiap potongan diunggah ke Blob (`meetings/{id}/{idx}.ogg`), lalu dicatat (`registerChunk`) beserta peta wilayah suara.
4. `finalizeUpload` mengubah status rapat menjadi *processing* dan mengantrekan langkah AI sesuai pilihan.

### 4.2 Di server — workflow `processMeeting`

Setiap panggilan `runStep` mengerjakan satu hal, berurutan:

| Urutan | Langkah | Detail |
|---|---|---|
| 1 | **Transkripsi** | Satu potongan per panggilan → Whisper `verbose_json` → segmen + skor kualitas. Mandarin di segmen dikonversi ke Tradisional Taiwan. |
| 2 | **Finalisasi** | Gabung Teks asli, **hapus audio dari Blob**, tandai selesai. |
| 3 | **Label pembicara** | (opsional) per batch teks, roster pembicara dibawa antar-batch agar label konsisten. |
| 4 | **Rapikan teks** | (opsional) per batch, bahasa asli. |
| 5 | **Notulen** | Rapat pendek: langsung satu notulen. Rapat panjang: catatan per bagian (*map*) → satu notulen akhir (*reduce*). Judul otomatis diisi dari sini. |
| 6 | **Terjemahan** | Per batch, dirapikan sekaligus diterjemahkan. |
| 7 | **Selesai** | Langkah yang gagal 3× atau memakai model cadangan dicatat sebagai peringatan di atas hasil. |

Hasil `runStep` ke workflow: `working` (lanjut), `wait` (kuota habis, tidur *n* detik), `busy` (klaim masih dipegang percobaan lain, cek lagi 30 detik), `done`, `error`.

Halaman rapat yang terbuka menyegarkan data tiap 4 detik dan tiap menit memastikan workflow-nya hidup; rapat lama yang sempat terhenti otomatis lanjut saat dibuka.

Gagal sementara diulang otomatis hingga 3×; langkah AI yang tetap gagal ditandai error tetapi **langkah lain tetap jalan**. Transkrip tidak pernah hilang karena kegagalan langkah AI.

Pengaman pipeline:
- Klaim dianggap basi setelah 6 menit (lebih lama dari batas fungsi 5 menit). Percobaan yang mati di tengah jalan (waktu habis) tetap dihitung sebagai kegagalan, jadi tidak berulang tanpa akhir.
- Setiap tulisan hasil hanya berlaku bila klaimnya masih milik pemanggil itu, sehingga percobaan lain yang mengambil alih tidak tertimpa progres lama.
- Audio hanya diterima selama status *uploading*; finalisasi bersifat idempoten (klik ganda aman); proses ulang menjadwalkan langkah dalam satu batch atomik.
- Ukuran tiap permintaan AI (teks + konteks + daftar istilah + jawaban) dijaga di bawah 8 ribu token/menit.

---

## 5. Model AI & kuota Groq

| Pekerjaan | Model | Alasan |
|---|---|---|
| Transkripsi | `whisper-large-v3` (Akurat) / `whisper-large-v3-turbo` (Cepat) | Pilihan di form. Bila kuotanya habis, model satunya dipakai (lihat di bawah). |
| Terjemahan, notulen akhir, teks rapi | `openai/gpt-oss-120b` (**utama**) | Hasil yang dibaca, butuh kualitas terbaik |
| Label pembicara, catatan awal notulen | `openai/gpt-oss-20b` (**ringan**) | Tugas ringan, hemat kuota model utama |
| Cadangan | `qwen/qwen3.8-27b` | Dipakai otomatis bila kuota **harian** model di atas habis. Memakai mode JSON biasa (strict hanya untuk gpt-oss); semua JSON divalidasi sebelum disimpan. |

**Dua model Whisper.** Kuota Whisper gratis (30 menit audio/jam, 2 jam/hari) dihitung per model. Bila large-v3 habis dan harus menunggu >2 menit, potongan itu dicoba dengan turbo. Karena turbo sedikit kurang akurat (salah kata ±12% vs ±10% menurut Groq), hasilnya hanya dipakai bila ≥95% durasi ucapan ditranskrip dengan yakin dan ≤3% ucapan terlewat (`turboAcceptable`); bila tidak, potongan itu menunggu large-v3. Rapat yang mengandung aksara Mandarin/Jepang/Korea (konteks, istilah, atau potongan sebelumnya) tidak pernah memakai turbo. Langkah Transkripsi mencatat jumlahnya, mis. "3 potongan · 1 turbo". Pilihan **Lebih akurat** di form tidak pernah memakai turbo. Pilihan "Cepat" yang habis pindah ke large-v3 tanpa syarat.

**Konteks panjang** (≥1.000 karakter) diringkas sekali (`condenseContext`) untuk langkah yang dikirim per bagian: terjemahan, rapikan, catatan notulen. Nama, singkatan, angka, aksara Mandarin, dan padanan ("A = B") diperiksa oleh kode; yang hilang ditambahkan kembali (`safeBrief`). Bila tidak bisa diperiksa atau tidak hemat, konteks asli dipakai. Istilah khusus tidak pernah diringkas. Notulen akhir dan label pembicara tetap memakai konteks asli.

Aturan saat kena batas (HTTP 429):
- Batas **per menit** → tunggu (jam lanjut tampil di layar), tetap pakai model terbaik.
- Batas **per hari** → langsung pindah ke model cadangan. Hasilnya diberi label "model cadangan" dan peringatan "bisa diproses ulang besok".

Tier gratis Groq ±200 ribu token/hari per model dan 8 ribu token/menit. Teks dikirim per batch kecil (`BATCH_CHARS` di `src/features/processing/prompts/batch-budget.ts`); aksara Mandarin dihitung 3× lebih berat karena lebih padat token. Perkiraan kapasitas dengan pilihan default: **±5 jam rapat per hari**.

Cek model & kuota: `node scripts/check-groq.mjs` (butuh `GROQ_API_KEY` di `.env.local`). Kuota harian per model: console.groq.com/settings/limits.

---

## 6. Bahasa campuran & Mandarin

Rapat sering bercampur Indonesia, Inggris, dan Mandarin Tradisional.

- **Bahasa rapat AUTO (default):** Whisper menebak bahasa per potongan audio. Pada mode ini Whisper **tidak** diberi teks potongan sebelumnya sebagai prompt (itu membuatnya cenderung ikut bahasa sebelumnya lalu menerjemahkan); hanya daftar istilah.
- Pilih ID/EN/中文 hanya bila satu rapat penuh satu bahasa.
- **Terjemahan** menerjemahkan **semua** bagian ke bahasa tujuan; bagian yang sudah berbahasa tujuan cukup dirapikan. Nama & istilah dibiarkan asli.
- **Teks rapi** tidak menerjemahkan: campuran tetap campuran.
- **Mandarin → Tradisional Taiwan:** Whisper cenderung mengeluarkan aksara Sederhana. Segmen transkrip, teks rapi, dan terjemahan **ke Mandarin** dikonversi dengan kamus OpenCC (`cn → twp`, termasuk istilah Taiwan: 软件→軟體, 视频→影片). Terjemahan ke bahasa lain (mis. Jepang) tidak disentuh. **Teks asli tidak diubah.**

---

## 7. Penanda kualitas

| Penanda | Sumber |
|---|---|
| **[kurang jelas]** | Skor Whisper per segmen: `avg_logprob < -1`, `compression_ratio > 2.4`, atau `no_speech_prob > 0.6` dengan logprob rendah. |
| **[tidak terdengar]** | Ada suara (dari peta wilayah suara ffmpeg) yang tidak tertutup teks Whisper ≥2,5 detik. |
| **(perlu konfirmasi)** | Ditulis AI di notulen/terjemahan bila sumbernya bertanda di atas. AI diperintahkan tidak menebak isi yang tidak terdengar. |

Segmen bertanda tidak pernah dibuang. Teks asli tetap murni tanpa penanda.

---

## 8. Database

Skema: `src/db/schema.ts`. Migrasi: `drizzle/` (0000 init, 0001 klaim potongan, 0002 state langkah).

```
meeting ──┬── audio_chunk        potongan audio (url Blob sementara, status, teks mentah)
          ├── segment            segmen transkrip (waktu, teks, flag, skor, label pembicara)
          ├── processing_step    progres per langkah (status, detail, state jsonb, klaim)
          ├── minutes            ringkasan + JSON mentah notulen + model
          ├── topic              topik & poin
          ├── decision           keputusan (+ perlu konfirmasi)
          ├── action_item        tugas, PIC, tenggat, selesai
          ├── document           teks rapi / terjemahan (satu per jenis)
          └── participant        label pembicara → nama & peran
person, glossary_term            (disiapkan untuk Fase 4: koreksi peserta & istilah global)
```

`meeting.options` (jsonb): `{ tidy, minutes, minutesLang, speakers, translateTo, autoTitle }`.

`processing_step.state` (jsonb): `{ i, n, parts?, roster?, attempts?, backup? }` — bagian berikutnya, jumlah bagian, hasil sementara per bagian, roster pembicara, jumlah percobaan, dan tanda pemakaian model cadangan.

---

## 9. Struktur kode

Aturan: folder dibagi per **fitur**, satu berkas satu tanggung jawab (**SRP**), fungsi dipecah kecil (**Extract Function**) dan kasus gagal keluar lebih dulu (**Guard Clauses**).

```
src/
├─ app/                    rute saja (tipis): halaman, layout, API, manifest, ikon, globals.css
├─ features/
│  ├─ auth/                login satu password: actions, form, token sesi, requireSession
│  ├─ new-meeting/         halaman rapat baru
│  │  ├─ audio/            ffmpeg (konversi & potong), perekam, unggah; plan & ffmpeg-log — murni
│  │  ├─ components/       recorder/, upload/, form/
│  │  └─ hooks/            use-recording, use-file-upload, use-meeting-form, use-flow (tahap & progres)
│  ├─ meetings/            riwayat & halaman rapat
│  │  ├─ actions/          server actions, satu berkas per aksi
│  │  ├─ server/           query data, pembersih isian, pemetaan data
│  │  ├─ components/       list/, detail/ (progress/, results/, reprocess/)
│  │  └─ hooks/            pemantau proses, form proses ulang
│  ├─ processing/          mesin pemroses di server
│  │  ├─ workflow/         process-meeting (penggerak), start-processing (satu per rapat)
│  │  ├─ pipeline/         run-step: menentukan unit kerja berikutnya
│  │  ├─ transcription/    klaim & transkripsi potongan, dua model Whisper, penanda mutu
│  │  ├─ llm/              langkah pembicara, rapikan, notulen, terjemahan + penyimpanannya
│  │  ├─ prompts/          prompt & skema JSON tiap langkah AI
│  │  ├─ ai/               klien Groq, rantai model, penanganan kuota
│  │  ├─ steps/            daftar, nama, dan status langkah
│  │  └─ text/             pembagian batch, bobot token, ringkasan konteks, Mandarin Taiwan — murni
│  └─ exports/             lib/ MD, TXT, SRT — murni; server/ Word & respons unduhan
├─ shared/                 dipakai lintas fitur: ui/ (komponen dasar), layout/, hooks/, lib/
├─ db/                     schema.ts, index.ts (koneksi lazy)
└─ proxy.ts                wajib login untuk semua halaman & API (kecuali jalur internal Workflow, login, aset, berkas PWA)
```

Arah ketergantungan: `app` → `new-meeting` → `meetings` → `processing`, `exports`, `auth` → `shared`, `db`. Berkas murni yang diuji memakai impor relatif berakhiran `.ts` (syarat `node --test`).

```
public/  sw.js, offline.html, icons/, ffmpeg/ (disalin otomatis, tidak di-commit)
scripts/ copy-ffmpeg.mjs, make-icons.mjs, check-groq.mjs, scan-security.mjs
tests/   unit test, uji acak (fuzz.test.ts), dan uji keamanan (node --test)
```

---

## 10. Keamanan & privasi

- **Login satu password** (`APP_PASSWORD`). Sesi = cookie httpOnly bertanda tangan HMAC (`SESSION_SECRET`), berlaku 30 hari. Login gagal diperlambat 800 ms.
- `proxy.ts` menolak semua halaman/API tanpa sesi; tiap server action & route juga memanggil `requireSession()`.
- **Audio:** Blob privat, token upload hanya untuk path `meetings/{uuid}/{n}.ogg`, tipe `audio/ogg`, ≤30 MB; **dihapus setelah transkripsi**.
- **Groq** tidak memakai data API untuk melatih model. Zero Data Retention bisa dinyalakan di Groq → Data Controls.
- **Service worker** hanya menyimpan halaman offline; **data rapat tidak pernah di-cache di perangkat**.
- Rahasia (`.env.local`) tidak di-commit; `npm run scan` memeriksanya.
- **Header keamanan** (`next.config.ts`): tidak bisa dibingkai situs lain, alamat rapat tidak terkirim ke situs lain.
- **Pesan galat** yang disimpan/ditampilkan tidak memuat isi rapat (`errMsg`). Galat query yang tidak tertangkap di server action masih dicatat lengkap oleh Next.js di log Vercel.
- **Belum ada:** pembatas percobaan login per IP. Pakai password panjang, atau pasang aturan rate limit di Vercel Firewall untuk `/login`.

---

## 11. PWA (iPhone)

Pasang: buka di **Safari** → **Bagikan** → **Tambah ke Layar Utama**. Login sekali lagi di aplikasi (sesi PWA terpisah dari Safari).

- Layar penuh, bilah status hitam, ikon logo dot-matrix "T".
- Offline → halaman "Tidak ada koneksi".
- Batasan iOS: rekaman berhenti bila layar terkunci/berpindah aplikasi (bagian yang sudah terunggah aman); rekam audio tab tidak tersedia.
- Ubah logo: edit `LOGO` di `scripts/make-icons.mjs` & `src/shared/ui/logo-mark.tsx`, lalu `node scripts/make-icons.mjs` (butuh Edge/Chrome).

---

## 12. Setup lokal & deploy

### Variabel lingkungan

| Nama | Isi |
|---|---|
| `DATABASE_URL` | Koneksi Neon Postgres |
| `BLOB_READ_WRITE_TOKEN` | Token Vercel Blob store |
| `GROQ_API_KEY` | API key Groq |
| `APP_PASSWORD` | Password login |
| `SESSION_SECRET` | String acak ≥32 karakter |

### Lokal

```bash
npm install            # juga menyalin ffmpeg.wasm ke public/ffmpeg
cp .env.example .env.local   # lalu isi
npm run db:migrate
npm run dev            # http://localhost:3000
```

### Vercel

1. Import repo GitHub.
2. **Storage** → tambah **Neon** dan **Blob** (env terisi otomatis).
3. Tambah `GROQ_API_KEY`, `APP_PASSWORD`, `SESSION_SECRET`.
4. Migrasi dari lokal: `npm run db:migrate` (memakai `DATABASE_URL` di `.env.local`).
5. Push ke `main` → deploy otomatis.

Setiap perubahan `src/db/schema.ts`: `npm run db:generate` → periksa SQL di `drizzle/` → `npm run db:migrate`.

### Script

| Perintah | Fungsi |
|---|---|
| `npm run dev` / `build` / `start` | Development / build / jalankan produksi |
| `npm run typecheck` | Generate tipe rute + cek TypeScript |
| `npm run lint` | ESLint |
| `npm test` | Unit test, uji acak ±60.000 masukan berbenih tetap, dan uji keamanan |
| `npm run scan` | Cari rahasia di kode, riwayat git & bundel browser, serta server action tanpa cek sesi (setelah build) |
| `npm run check` | Semua pemeriksaan di atas sekaligus |
| `npm run db:generate` / `db:migrate` / `db:studio` | Migrasi & lihat database |
| `node scripts/check-groq.mjs` | Uji model Groq & sisa kuota |
| `node scripts/make-icons.mjs` | Buat ulang ikon dari logo |

---

## 13. Batasan & pemecahan masalah

| Gejala | Penyebab / solusi |
|---|---|
| "Menunggu kuota Groq" lama | Batas per menit/hari. Biarkan, tab boleh ditutup. Riwayat proses: Vercel → proyek → **Workflows** (lokal: `npx workflow web`). |
| Peringatan "model cadangan" | Kuota harian model utama habis. Besok: **Proses ulang** langkah itu. |
| Bagian campuran bahasa ikut terjemah/aneh di transkrip | Sifat Whisper pada mode AUTO. Terjemahan Indonesia biasanya tetap benar karena memakai konteks. |
| Status "Unggahan belum selesai" | Rekaman/unggahan terputus. Klik **Proses yang sudah terunggah** atau hapus. |
| Langkah AI error setelah 3× | Transkrip aman. Coba **Proses ulang** langkah itu. |
| Rekaman iPhone berhenti | Layar terkunci / pindah aplikasi. Biarkan layar menyala. |
| Status "Terhenti" saat transkripsi | Potongan gagal 3×. Audio masih tersimpan sampai transkripsi selesai → klik **Coba lagi**. |
| Halaman offline muncul | Tidak ada internet; ketuk **Coba lagi**. |

Fase berikutnya (belum dibuat): koreksi nama/peran peserta, daftar istilah global, action item lintas rapat, pencarian isi semua rapat, tanya-jawab isi rapat.
