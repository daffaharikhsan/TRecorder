"use client";

// MOCKUP STATIS — hanya untuk meninjau gaya visual. Semua data di bawah adalah contoh.
import { useEffect, useState } from "react";
import {
  ArrowRight, Check, Copy, Download, FileAudio, Menu, Mic, Moon, Pause, Plus,
  RotateCw, Search, Square, Sun, Trash2, Upload, X,
} from "lucide-react";
import { cn } from "@/lib/utils";

/* ================= Data contoh ================= */

const MEETINGS = [
  { title: "Rapat Mingguan Tim Produksi", date: "10 DES · 14:00", dur: "01:12", status: "done" },
  { title: "Evaluasi Vendor Packaging", date: "10 DES · 09:30", dur: "00:48", status: "processing" },
  { title: "Kick-off Proyek Q1 2027", date: "08 DES · 10:00", dur: "01:35", status: "done" },
  { title: "Sync Mingguan QA", date: "05 DES · 15:00", dur: "00:32", status: "done" },
  { title: "Review Anggaran Desember", date: "03 DES · 13:00", dur: "00:57", status: "error" },
] as const;

const RAW_TEXT = `Oke kita mulai ya rapat mingguan tim produksi. Pertama dari sisi produksi dulu, Pak Budi silakan. Baik Pak terima kasih jadi untuk minggu ini output line dua sudah mencapai delapan puluh persen dari target ada kendala di mesin filling yang sempat berhenti sekitar dua jam hari Selasa. Itu sudah diperbaiki? Sudah Pak, teknisi sudah ganti seal-nya tapi kita perlu stok cadangan. Oke. Mbak Sari dari QA ada temuan? Ada Pak, reject rate naik ke tiga koma dua persen, kebanyakan dari label miring setelah ganti roll. Jadi kita usul kalibrasi ulang applicator setiap ganti roll. Setuju, itu kita jalankan mulai Senin. Budi tolong buatkan SOP-nya ya paling lambat Jumat.`;

type Seg = { t: string; who?: string; text: string; flag?: "unclear" | "inaudible"; gap?: string };
const SEGMENTS: Seg[] = [
  { t: "00:00:04", who: "P1 · Andi", text: "Oke kita mulai ya rapat mingguan tim produksi." },
  { t: "00:00:09", who: "P1 · Andi", text: "Pertama dari sisi produksi dulu, Pak Budi silakan." },
  { t: "00:00:15", who: "P2 · Budi", text: "Baik Pak, terima kasih. Jadi untuk minggu ini output line dua sudah mencapai delapan puluh persen dari target." },
  { t: "00:00:26", who: "P2 · Budi", text: "Ada kendala di mesin filling yang sempat berhenti sekitar dua jam hari Selasa." },
  { t: "00:00:33", who: "P1 · Andi", text: "Itu sudah diperbaiki?" },
  { t: "00:00:35", who: "P2 · Budi", text: "Sudah Pak, teknisi sudah ganti seal-nya", flag: "unclear" },
  { t: "00:00:39", text: "", flag: "inaudible", gap: "~4 DTK" },
  { t: "00:00:43", who: "P2 · Budi", text: "tapi kita perlu stok cadangan." },
  { t: "00:00:47", who: "P1 · Andi", text: "Oke. Mbak Sari dari QA ada temuan?" },
  { t: "00:00:51", who: "P3 · Sari", text: "Ada Pak, reject rate naik ke tiga koma dua persen, kebanyakan dari label miring setelah ganti roll." },
  { t: "00:01:02", who: "P3 · Sari", text: "Jadi kita usul kalibrasi ulang applicator setiap ganti roll." },
  { t: "00:01:08", who: "P1 · Andi", text: "Setuju, itu kita jalankan mulai Senin. Budi tolong buatkan SOP-nya ya, paling lambat Jumat." },
];

const TIDY = [
  { t: "00:00:04", who: "Andi", text: "Oke, kita mulai rapat mingguan tim produksi. Pertama dari sisi produksi dulu — Pak Budi, silakan." },
  { t: "00:00:15", who: "Budi", text: "Baik, Pak, terima kasih. Untuk minggu ini, output line 2 sudah mencapai 80% dari target. Ada kendala di mesin filling yang sempat berhenti sekitar dua jam pada hari Selasa." },
  { t: "00:00:33", who: "Budi", text: "Sudah diperbaiki, Pak — teknisi sudah mengganti seal-nya [tidak terdengar], tetapi kita perlu stok cadangan." },
  { t: "00:00:47", who: "Sari", text: "Ada, Pak. Reject rate naik ke 3,2%, kebanyakan karena label miring setelah ganti roll. Kami usul kalibrasi ulang applicator setiap ganti roll." },
  { t: "00:01:08", who: "Andi", text: "Setuju, kita jalankan mulai Senin. Budi, tolong buatkan SOP-nya paling lambat Jumat." },
];

const TRANSLATION = [
  { t: "00:00:04", who: "Andi", text: "Okay, let's start the weekly production team meeting. Production first — Mr. Budi, please go ahead." },
  { t: "00:00:15", who: "Budi", text: "Thank you. This week, line 2 output reached 80% of target. The filling machine stopped for about two hours on Tuesday." },
  { t: "00:00:47", who: "Sari", text: "Yes. The reject rate rose to 3.2%, mostly crooked labels after roll changes. We propose recalibrating the applicator at every roll change." },
  { t: "00:01:08", who: "Andi", text: "Agreed, starting Monday. Budi, please prepare the SOP by Friday." },
];

const STEPS = [
  { label: "Konversi audio", detail: "86,4 MB → 14,2 MB", status: "done" },
  { label: "Unggah", detail: "3 potongan", status: "done" },
  { label: "Transkripsi", detail: "Potongan 2/3", status: "running" },
  { label: "Perkiraan pembicara", detail: "", status: "pending" },
  { label: "Rapikan teks", detail: "", status: "pending" },
  { label: "Notulen", detail: "", status: "pending" },
  { label: "Hapus audio", detail: "", status: "pending" },
] as const;

const GLYPH = [30, 55, 80, 45, 95, 60, 35, 70, 100, 50, 25, 65, 90, 40, 75, 55, 30, 85, 60, 45, 95, 35, 70, 50, 80, 40, 60, 30];

/* ================= Komponen kecil ================= */

function Panel({ className, children }: { className?: string; children: React.ReactNode }) {
  return <section className={cn("rounded-[28px] border bg-card p-5 md:p-6", className)}>{children}</section>;
}

function Label({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("label-mono text-muted-foreground", className)}>{children}</div>;
}

function Toggle({ on, onChange }: { on: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={() => onChange(!on)}
      className={cn(
        "relative h-7 w-12 shrink-0 rounded-full border transition-colors",
        on ? "border-foreground bg-foreground" : "border-input bg-transparent",
      )}
    >
      <span
        className={cn(
          "absolute top-1/2 size-5 -translate-y-1/2 rounded-full transition-all",
          on ? "left-[22px] bg-background" : "left-[3px] bg-muted-foreground",
        )}
      />
    </button>
  );
}

function Pill({ active, children, onClick }: { active?: boolean; children: React.ReactNode; onClick?: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "label-mono shrink-0 rounded-full border px-4 py-2 transition-colors",
        active ? "border-foreground bg-foreground text-background" : "text-muted-foreground hover:text-foreground",
      )}
    >
      {children}
    </button>
  );
}

function StatusDot({ status }: { status: string }) {
  return (
    <span
      className={cn(
        "inline-block size-2 rounded-full",
        status === "processing" && "bg-signal animate-blink-dot",
        status === "error" && "bg-signal",
        status === "done" && "bg-foreground/30",
      )}
    />
  );
}

function CopyButton({ text, big }: { text: string; big?: boolean }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        await navigator.clipboard.writeText(text);
        setDone(true);
        setTimeout(() => setDone(false), 1500);
      }}
      className={cn(
        "label-mono inline-flex items-center gap-2 rounded-full transition-colors",
        big
          ? "bg-foreground px-5 py-3 text-background hover:opacity-90"
          : "border px-4 py-2 text-muted-foreground hover:text-foreground",
      )}
    >
      {done ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
      {done ? "Tersalin" : big ? "Salin semua" : "Salin"}
    </button>
  );
}

function Brand() {
  return (
    <div className="flex items-center gap-2.5">
      <span className="size-3 rounded-full bg-signal" />
      <span className="font-dot text-2xl font-extrabold tracking-wider">TRECORDER</span>
    </div>
  );
}

/* ================= Sidebar ================= */

function Sidebar() {
  return (
    <aside className="sticky top-6 hidden h-[calc(100dvh-3rem)] w-72 shrink-0 flex-col gap-4 lg:flex">
      <div className="px-2 pt-1"><Brand /></div>
      <button className="label-mono flex items-center justify-center gap-2 rounded-full bg-foreground py-3.5 text-background">
        <Plus className="size-4" /> Rapat baru
      </button>
      <div className="flex items-center gap-2 rounded-full border bg-card px-4 py-2.5">
        <Search className="size-4 text-muted-foreground" />
        <input placeholder="Cari semua rapat…" className="w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground" />
      </div>
      <Label className="px-2 pt-2">Riwayat</Label>
      <nav className="-mx-1 flex flex-col gap-1 overflow-y-auto">
        {MEETINGS.map((m, i) => (
          <a
            key={m.title}
            className={cn(
              "flex items-center gap-3 rounded-2xl px-3 py-3 transition-colors hover:bg-card",
              i === 0 && "border bg-card",
            )}
          >
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-medium">{m.title}</div>
              <div className="label-mono mt-1 flex items-center gap-2 text-muted-foreground">
                <StatusDot status={m.status} /> {m.date}
              </div>
            </div>
            <span className="font-dot text-lg font-semibold text-muted-foreground">{m.dur}</span>
          </a>
        ))}
      </nav>
    </aside>
  );
}

/* ================= Layar: Rapat baru ================= */

function NewMeetingScreen() {
  const [opts, setOpts] = useState({ minutes: true, tidy: true, speakers: true, translate: false, tab: true });
  const [lang, setLang] = useState("ID");
  const [model, setModel] = useState("AKURAT");
  const set = (k: keyof typeof opts) => (v: boolean) => setOpts((o) => ({ ...o, [k]: v }));

  return (
    <div className="space-y-5">
      <header className="flex items-end justify-between">
        <div>
          <Label>Rapat baru</Label>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight">Rekam atau unggah</h1>
        </div>
      </header>

      <div className="grid gap-5 md:grid-cols-2">
        {/* Perekam */}
        <Panel className="flex flex-col">
          <div className="flex items-center justify-between">
            <Label>Rekam</Label>
            <span className="label-mono flex items-center gap-2 text-signal">
              <span className="size-2 rounded-full bg-signal animate-blink-dot" /> Rec
            </span>
          </div>
          <div className="mt-6 font-dot text-6xl font-extrabold tracking-wider md:text-7xl">00:42:17</div>
          <div className="mt-6 flex h-16 items-center justify-between" aria-hidden>
            {GLYPH.map((h, i) => (
              <span
                key={i}
                className="w-1.5 rounded-full bg-foreground animate-glyph"
                style={{ height: `${h}%`, animationDelay: `${(i % 7) * 0.12}s` }}
              />
            ))}
          </div>
          <div className="mt-6 flex items-center justify-between gap-3 border-t pt-4">
            <span className="text-sm">Sertakan audio tab (rapat online)</span>
            <Toggle on={opts.tab} onChange={set("tab")} />
          </div>
          <div className="mt-6 flex items-center gap-4">
            <button className="grid size-16 place-items-center rounded-full bg-signal text-signal-foreground" aria-label="Selesai rekam">
              <Square className="size-5 fill-current" />
            </button>
            <button className="grid size-12 place-items-center rounded-full border" aria-label="Jeda">
              <Pause className="size-4" />
            </button>
            <div className="label-mono ml-auto text-right text-muted-foreground">
              4 potongan<br />tersimpan aman
            </div>
          </div>
        </Panel>

        {/* Unggah */}
        <Panel className="flex flex-col">
          <Label>Unggah file</Label>
          <label className="dot-grid mt-4 flex flex-1 cursor-pointer flex-col items-center justify-center gap-3 rounded-3xl border-2 border-dashed p-8 text-center transition-colors hover:border-foreground/40">
            <span className="grid size-14 place-items-center rounded-full border bg-card">
              <Upload className="size-5" />
            </span>
            <span className="label-mono">Seret file audio ke sini</span>
            <span className="text-xs text-muted-foreground">mp3 · m4a · wav · ogg · webm · mp4 — ukuran bebas</span>
          </label>
          <div className="mt-4 flex items-center gap-3 rounded-2xl bg-secondary p-3.5">
            <span className="grid size-10 place-items-center rounded-full bg-card"><FileAudio className="size-4" /></span>
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-medium">rapat-produksi-10des.m4a</div>
              <div className="label-mono mt-0.5 text-muted-foreground">86,4 MB → 14,2 MB · 3 potongan</div>
            </div>
            <button className="text-muted-foreground hover:text-foreground" aria-label="Hapus file"><X className="size-4" /></button>
          </div>
        </Panel>
      </div>

      {/* Detail */}
      <Panel className="space-y-4">
        <Label>Detail rapat</Label>
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Judul" hint="kosongkan = otomatis">
            <input className="field" defaultValue="Rapat Mingguan Tim Produksi" />
          </Field>
          <Field label="Bahasa rapat">
            <div className="flex gap-2">
              {["ID", "EN", "AUTO"].map((l) => <Pill key={l} active={lang === l} onClick={() => setLang(l)}>{l}</Pill>)}
            </div>
          </Field>
        </div>
        <Field label="Konteks & peserta" hint="membantu notulen & ejaan nama">
          <textarea className="field min-h-20" defaultValue="Peserta: Andi (Kepala Produksi), Budi (Supervisor Line 2), Sari (QA). Agenda: evaluasi mingguan." />
        </Field>
        <Field label="Daftar istilah">
          <div className="flex flex-wrap items-center gap-2 rounded-2xl border bg-background p-2">
            {["line 2", "filling", "applicator", "reject rate", "SOP"].map((t) => (
              <span key={t} className="flex items-center gap-1.5 rounded-full bg-secondary px-3 py-1 text-sm">
                {t} <X className="size-3 text-muted-foreground" />
              </span>
            ))}
            <input placeholder="Tambah…" className="min-w-24 flex-1 bg-transparent px-2 text-sm outline-none" />
          </div>
        </Field>
      </Panel>

      {/* Opsi */}
      <Panel>
        <Label>Hasil yang dibuat</Label>
        <div className="mt-2 divide-y">
          <OptionRow title="Notulen" desc="Ringkasan, peserta & peran, keputusan, action item" on={opts.minutes} onChange={set("minutes")} />
          <OptionRow title="Rapikan teks" desc="Paragraf & tanda baca, tanpa meringkas" on={opts.tidy} onChange={set("tidy")} />
          <OptionRow title="Label pembicara" badge="Perkiraan" desc="Ditebak dari pola percakapan, bisa dikoreksi" on={opts.speakers} onChange={set("speakers")} />
          <OptionRow title="Terjemahkan" desc="Ke bahasa lain" on={opts.translate} onChange={set("translate")} />
          <div className="flex flex-wrap items-center justify-between gap-3 py-4">
            <div>
              <div className="font-medium">Model transkripsi</div>
              <div className="text-sm text-muted-foreground">Whisper large-v3 di Groq</div>
            </div>
            <div className="flex gap-2">
              {["AKURAT", "CEPAT"].map((m) => <Pill key={m} active={model === m} onClick={() => setModel(m)}>{m}</Pill>)}
            </div>
          </div>
        </div>
      </Panel>

      <button className="label-mono flex w-full items-center justify-center gap-3 rounded-full bg-foreground py-4 text-sm text-background md:ml-auto md:w-auto md:px-10">
        Mulai proses <ArrowRight className="size-4" />
      </button>
    </div>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block space-y-2">
      <span className="flex items-baseline gap-2 text-sm font-medium">
        {label} {hint && <span className="text-xs font-normal text-muted-foreground">{hint}</span>}
      </span>
      {children}
    </label>
  );
}

function OptionRow(props: { title: string; desc: string; badge?: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="flex items-center justify-between gap-4 py-4">
      <div>
        <div className="flex items-center gap-2 font-medium">
          {props.title}
          {props.badge && <span className="label-mono rounded-full border px-2 py-0.5 text-[10px] text-muted-foreground">{props.badge}</span>}
        </div>
        <div className="text-sm text-muted-foreground">{props.desc}</div>
      </div>
      <Toggle on={props.on} onChange={props.onChange} />
    </div>
  );
}

/* ================= Layar: Proses ================= */

function ProcessingScreen() {
  const pct = 47;
  return (
    <div className="space-y-5">
      <MeetingHeader title="Evaluasi Vendor Packaging" meta="10 DES 2026 · 09:30 · DURASI 00:48:12" />
      <div className="grid gap-5 md:grid-cols-[1fr_1.3fr]">
        <Panel className="flex flex-col justify-between">
          <Label>Progres</Label>
          <div className="my-8 font-dot text-8xl font-extrabold">{pct}%</div>
          <div className="grid grid-cols-[repeat(20,minmax(0,1fr))] gap-1.5" aria-hidden>
            {Array.from({ length: 40 }, (_, i) => (
              <span
                key={i}
                className={cn(
                  "aspect-square rounded-full",
                  i < Math.round((pct / 100) * 40) ? "bg-foreground" : "bg-foreground/12",
                  i === Math.round((pct / 100) * 40) && "bg-signal animate-blink-dot",
                )}
              />
            ))}
          </div>
          <p className="mt-6 text-sm text-muted-foreground">
            Tab boleh ditutup. Proses lanjut otomatis saat rapat ini dibuka lagi, dari perangkat mana pun.
          </p>
        </Panel>
        <Panel>
          <Label>Langkah</Label>
          <ol className="mt-3">
            {STEPS.map((s) => (
              <li key={s.label} className="flex items-center gap-4 border-b py-3.5 last:border-0">
                <span className="flex gap-1" aria-hidden>
                  {[0, 1, 2].map((d) => (
                    <span
                      key={d}
                      className={cn(
                        "size-1.5 rounded-full",
                        s.status === "done" && "bg-foreground",
                        s.status === "pending" && "bg-foreground/15",
                        s.status === "running" && "bg-signal animate-blink-dot",
                      )}
                      style={s.status === "running" ? { animationDelay: `${d * 0.2}s` } : undefined}
                    />
                  ))}
                </span>
                <span className={cn("flex-1", s.status === "pending" && "text-muted-foreground")}>{s.label}</span>
                <span className={cn("label-mono", s.status === "running" ? "text-signal" : "text-muted-foreground")}>
                  {s.status === "done" ? s.detail || "Selesai" : s.status === "running" ? s.detail : "—"}
                </span>
              </li>
            ))}
          </ol>
          <div className="label-mono mt-4 flex items-center justify-between rounded-2xl bg-secondary px-4 py-3 text-muted-foreground">
            <span>Menunggu kuota Groq</span>
            <span className="font-dot text-base text-foreground">00:38</span>
          </div>
        </Panel>
      </div>
    </div>
  );
}

/* ================= Layar: Hasil ================= */

function MeetingHeader({ title, meta, actions }: { title: string; meta: string; actions?: boolean }) {
  return (
    <header className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
      <div>
        <Label>{meta}</Label>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">{title}</h1>
      </div>
      {actions && (
        <div className="flex flex-wrap gap-2">
          <button className="label-mono flex items-center gap-2 rounded-full bg-foreground px-5 py-2.5 text-background">
            <Download className="size-3.5" /> Unduh
          </button>
          <button className="label-mono flex items-center gap-2 rounded-full border px-5 py-2.5">
            <RotateCw className="size-3.5" /> Proses ulang
          </button>
          <button className="grid size-10 place-items-center rounded-full border text-signal" aria-label="Hapus">
            <Trash2 className="size-4" />
          </button>
        </div>
      )}
    </header>
  );
}

const TABS = ["Notulen", "Teks rapi", "Transkrip", "Teks asli", "Terjemahan"] as const;

function ResultScreen() {
  const [tab, setTab] = useState<(typeof TABS)[number]>("Notulen");
  return (
    <div className="space-y-5">
      <MeetingHeader title="Rapat Mingguan Tim Produksi" meta="10 DES 2026 · 14:00 · Whisper large-v3 · gpt-oss-120b" actions />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Durasi" value="01:12" />
        <Stat label="Pembicara" value="3" />
        <Stat label="Action item" value="2" />
        <Stat label="Kurang jelas" value="1" signal />
      </div>

      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:px-0">
        {TABS.map((t) => <Pill key={t} active={tab === t} onClick={() => setTab(t)}>{t}</Pill>)}
      </div>

      {tab === "Notulen" && <MinutesTab />}
      {tab === "Teks rapi" && <ParagraphTab items={TIDY} />}
      {tab === "Transkrip" && <TranscriptTab />}
      {tab === "Teks asli" && <RawTab />}
      {tab === "Terjemahan" && <ParagraphTab items={TRANSLATION} label="English" />}
    </div>
  );
}

function Stat({ label, value, signal }: { label: string; value: string; signal?: boolean }) {
  return (
    <div className="rounded-3xl border bg-card p-4">
      <Label className="flex items-center gap-2">
        {signal && <span className="size-1.5 rounded-full bg-signal" />} {label}
      </Label>
      <div className="mt-3 font-dot text-4xl font-extrabold">{value}</div>
    </div>
  );
}

function RawTab() {
  return (
    <Panel>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Label>Output Whisper apa adanya</Label>
          <p className="mt-1 text-sm text-muted-foreground">Tanpa timestamp, tanpa perapian, tanpa penanda.</p>
        </div>
        <CopyButton text={RAW_TEXT} big />
      </div>
      <p className="mt-5 whitespace-pre-wrap rounded-2xl bg-secondary p-5 leading-relaxed">{RAW_TEXT}</p>
    </Panel>
  );
}

function TranscriptTab() {
  return (
    <Panel>
      <div className="flex items-center gap-3">
        <div className="flex flex-1 items-center gap-2 rounded-full border bg-background px-4 py-2.5">
          <Search className="size-4 text-muted-foreground" />
          <input placeholder="Cari di transkrip…" className="w-full bg-transparent text-sm outline-none" />
        </div>
        <CopyButton text={SEGMENTS.map((s) => `[${s.t}] ${s.text}`).join("\n")} />
      </div>
      <div className="label-mono mt-4 flex flex-wrap gap-x-5 gap-y-1 text-muted-foreground">
        <span className="flex items-center gap-2"><span className="w-4 border-b-2 border-dotted border-signal" /> Kurang jelas</span>
        <span className="flex items-center gap-2"><span className="size-2 rounded-full border border-dashed border-foreground/60" /> Tidak terdengar</span>
        <span>~ Pembicara = perkiraan</span>
      </div>
      <div className="mt-4 divide-y">
        {SEGMENTS.map((s, i) =>
          s.flag === "inaudible" ? (
            <div key={i} className="grid grid-cols-[4.5rem_1fr] gap-3 py-3">
              <span className="label-mono pt-1 text-muted-foreground">{s.t.slice(3)}</span>
              <span className="label-mono w-fit rounded-full border border-dashed px-3 py-1 text-muted-foreground">
                [Tidak terdengar {s.gap}]
              </span>
            </div>
          ) : (
            <div key={i} className="grid grid-cols-[4.5rem_1fr] gap-3 py-3">
              <span className="label-mono pt-1 text-muted-foreground">{s.t.slice(3)}</span>
              <div>
                {s.who && <div className="label-mono mb-1 text-muted-foreground">~ {s.who}</div>}
                <span className={cn("leading-relaxed", s.flag === "unclear" && "underline decoration-signal decoration-dotted decoration-2 underline-offset-4")}>
                  {s.text}
                </span>
                {s.flag === "unclear" && (
                  <span className="label-mono ml-2 rounded-full border border-signal/50 px-2 py-0.5 text-[10px] text-signal">Kurang jelas</span>
                )}
              </div>
            </div>
          ),
        )}
      </div>
    </Panel>
  );
}

function ParagraphTab({ items, label }: { items: { t: string; who: string; text: string }[]; label?: string }) {
  const text = items.map((p) => `[${p.t}] ${p.who}: ${p.text}`).join("\n\n");
  return (
    <Panel>
      <div className="flex items-center justify-between">
        <Label>{label ?? "Dirapikan oleh gpt-oss-120b"}</Label>
        <CopyButton text={text} />
      </div>
      <div className="mt-5 space-y-5">
        {items.map((p, i) => (
          <p key={i} className="leading-relaxed">
            <span className="label-mono mr-2 text-muted-foreground">{p.t.slice(3)}</span>
            <strong className="font-semibold">{p.who}:</strong>{" "}
            {p.text.split("[tidak terdengar]").map((part, j, arr) => (
              <span key={j}>
                {part}
                {j < arr.length - 1 && (
                  <span className="label-mono mx-1 rounded-full border border-dashed px-2 py-0.5 text-[10px] text-muted-foreground">tidak terdengar</span>
                )}
              </span>
            ))}
          </p>
        ))}
      </div>
    </Panel>
  );
}

function MinutesTab() {
  const [done, setDone] = useState([false, true]);
  return (
    <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
      <div className="space-y-5">
        <Panel>
          <div className="flex items-center justify-between">
            <Label>Ringkasan</Label>
            <CopyButton text="(notulen lengkap)" />
          </div>
          <p className="mt-3 leading-relaxed">
            Output line 2 mencapai 80% target dengan kendala mesin filling berhenti ±2 jam pada Selasa. Reject rate naik ke 3,2% akibat label miring
            setelah ganti roll. Disepakati kalibrasi ulang applicator setiap ganti roll mulai Senin, dengan SOP disiapkan Budi.
          </p>
        </Panel>
        <Panel>
          <Label>Pembahasan</Label>
          <div className="mt-4 space-y-5">
            <Topic title="Produksi line 2" points={["Output 80% dari target mingguan", "Mesin filling berhenti ±2 jam (Selasa), seal sudah diganti", "Perlu stok seal cadangan"]} />
            <Topic title="Kualitas (QA)" points={["Reject rate naik ke 3,2%", "Penyebab utama: label miring setelah ganti roll"]} />
          </div>
        </Panel>
        <Panel>
          <Label>Keputusan</Label>
          <ul className="mt-3 space-y-3">
            <li className="flex gap-3"><span className="mt-2 size-1.5 shrink-0 rounded-full bg-foreground" />Kalibrasi ulang applicator setiap ganti roll, mulai Senin.</li>
            <li className="flex flex-wrap items-center gap-3">
              <span className="size-1.5 shrink-0 rounded-full bg-foreground" />Pengadaan stok seal cadangan.
              <span className="label-mono rounded-full border border-signal/50 px-2 py-0.5 text-[10px] text-signal">Perlu konfirmasi</span>
            </li>
          </ul>
        </Panel>
      </div>

      <div className="space-y-5">
        <Panel>
          <Label>Action items</Label>
          <ul className="mt-3 divide-y">
            {[
              { task: "Buat SOP kalibrasi applicator", pic: "Budi", due: "Jumat" },
              { task: "Kirim data reject per shift", pic: "Sari", due: "—" },
            ].map((a, i) => (
              <li key={a.task} className="flex gap-3 py-3.5">
                <button
                  onClick={() => setDone((d) => d.map((v, j) => (j === i ? !v : v)))}
                  className={cn("mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border", done[i] && "border-foreground bg-foreground text-background")}
                  aria-label="Tandai selesai"
                >
                  {done[i] && <Check className="size-3" />}
                </button>
                <div className={cn(done[i] && "text-muted-foreground line-through")}>
                  <div>{a.task}</div>
                  <div className="label-mono mt-1 text-muted-foreground">PIC {a.pic} · Tenggat {a.due}</div>
                </div>
              </li>
            ))}
          </ul>
        </Panel>
        <Panel>
          <Label>Peserta & peran</Label>
          <p className="mt-1 text-xs text-muted-foreground">Perkiraan dari isi percakapan — klik untuk koreksi.</p>
          <ul className="mt-3 space-y-2">
            {[
              ["P1", "Andi", "Pemimpin rapat · Kepala Produksi"],
              ["P2", "Budi", "Supervisor Line 2"],
              ["P3", "Sari", "QA"],
            ].map(([p, n, r]) => (
              <li key={p} className="flex items-center gap-3 rounded-2xl bg-secondary px-3 py-2.5">
                <span className="grid size-9 place-items-center rounded-full bg-card font-dot text-sm font-extrabold">{p}</span>
                <div>
                  <div className="text-sm font-medium">{n}</div>
                  <div className="text-xs text-muted-foreground">{r}</div>
                </div>
              </li>
            ))}
          </ul>
        </Panel>
        <Panel>
          <Label>Pertanyaan terbuka</Label>
          <p className="mt-3 text-sm">Berapa jumlah stok seal cadangan yang dibutuhkan?</p>
        </Panel>
      </div>
    </div>
  );
}

function Topic({ title, points }: { title: string; points: string[] }) {
  return (
    <div>
      <div className="font-medium">{title}</div>
      <ul className="mt-2 space-y-1.5 text-sm text-muted-foreground">
        {points.map((p) => (
          <li key={p} className="flex gap-3"><span className="mt-2 size-1 shrink-0 rounded-full bg-muted-foreground" />{p}</li>
        ))}
      </ul>
    </div>
  );
}

/* ================= Halaman ================= */

const SCREENS = ["Rapat baru", "Proses", "Hasil"] as const;

export default function MockupPage() {
  const [screen, setScreen] = useState<(typeof SCREENS)[number]>("Hasil");
  const [dark, setDark] = useState(true);

  // ?s=0|1|2 untuk membuka layar tertentu langsung
  useEffect(() => {
    const s = Number(new URLSearchParams(location.search).get("s"));
    // eslint-disable-next-line react-hooks/set-state-in-effect -- hanya bantuan pratinjau mockup
    if (SCREENS[s]) setScreen(SCREENS[s]);
  }, []);

  const toggleTheme = () => {
    document.documentElement.classList.toggle("dark", !dark);
    setDark(!dark);
  };

  return (
    <div className="dot-grid min-h-dvh">
      {/* Bar kontrol mockup (bukan bagian UI asli) */}
      <div className="sticky top-0 z-20 border-b bg-background/85 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center gap-2 overflow-x-auto px-4 py-2.5 md:px-6">
          <span className="label-mono mr-2 shrink-0 text-signal">Mockup</span>
          {SCREENS.map((s) => <Pill key={s} active={screen === s} onClick={() => setScreen(s)}>{s}</Pill>)}
          <button onClick={toggleTheme} className="ml-auto grid size-9 shrink-0 place-items-center rounded-full border" aria-label="Ganti tema">
            {dark ? <Sun className="size-4" /> : <Moon className="size-4" />}
          </button>
        </div>
      </div>

      {/* Header HP */}
      <div className="flex items-center justify-between px-4 pt-4 lg:hidden">
        <Brand />
        <div className="flex gap-2">
          <button className="grid size-10 place-items-center rounded-full bg-foreground text-background" aria-label="Rapat baru"><Mic className="size-4" /></button>
          <button className="grid size-10 place-items-center rounded-full border" aria-label="Riwayat"><Menu className="size-4" /></button>
        </div>
      </div>

      <div className="mx-auto flex max-w-7xl gap-8 p-4 md:p-6">
        <Sidebar />
        <main className="min-w-0 flex-1 pb-16">
          {screen === "Rapat baru" && <NewMeetingScreen />}
          {screen === "Proses" && <ProcessingScreen />}
          {screen === "Hasil" && <ResultScreen />}
        </main>
      </div>
    </div>
  );
}
