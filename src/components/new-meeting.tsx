"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { toast } from "sonner";
import { ArrowRight, Download, FileAudio, Mic, Pause, Play, RotateCw, Square, Upload, X } from "lucide-react";
import { createMeeting, finalizeUpload, type MeetingInput } from "@/app/(app)/actions";
import { GlyphBars } from "@/components/glyph-bars";
import { DotProgress, Field, GhostButton, Label, Panel, Pill, PrimaryButton, Toggle } from "@/components/nd";
import { processAudio } from "@/lib/audio/process";
import { MeetingRecorder, canCaptureTab } from "@/lib/audio/recorder";
import { setLeaveWarning } from "@/lib/audio/recording-guard";
import { fmtMB, uploadChunk } from "@/lib/audio/upload";
import { fmtTime } from "@/lib/transcript";
import { cn } from "@/lib/utils";

const PIECE_SEC = 10 * 60;
const LANGS = [
  ["", "AUTO"],
  ["id", "ID"],
  ["en", "EN"],
  ["zh", "中文"],
] as const;
export const TRANSLATE_TO = ["Indonesia", "English", "日本語 (Jepang)", "繁體中文 (Mandarin Tradisional)", "한국어 (Korea)"];

// starting = minta izin mikrofon & buat rapat; review = rekaman selesai tapi ada bagian gagal terunggah.
type Phase = "idle" | "starting" | "recording" | "finishing" | "review" | "processing";
type FailedPiece = { file: File; offset: number };

const noopSubscribe = () => () => {};

const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e));

export function NewMeeting() {
  const router = useRouter();

  /* ---- Form ---- */
  const [title, setTitle] = useState("");
  const [context, setContext] = useState("");
  const [terms, setTerms] = useState<string[]>([]);
  const [termInput, setTermInput] = useState("");
  const [language, setLanguage] = useState("");
  const [model, setModel] = useState("whisper-large-v3");
  const [bestOnly, setBestOnly] = useState(false);
  const [opts, setOpts] = useState({ minutes: true, tidy: false, speakers: false, translate: true });
  const [minutesLang, setMinutesLang] = useState("Indonesia");
  const [translateTo, setTranslateTo] = useState("Indonesia");
  const setOpt = (k: keyof typeof opts) => (v: boolean) => setOpts((o) => ({ ...o, [k]: v }));

  const input = (): MeetingInput => ({
    title,
    context,
    glossary: termInput.trim() ? [...terms, termInput.trim()] : terms,
    language,
    whisperModel: model,
    options: { ...opts, bestWhisperOnly: bestOnly, minutesLang, translateTo: opts.translate ? translateTo : null },
  });

  const addTerm = () => {
    const parts = termInput.split(",").map((t) => t.trim()).filter(Boolean);
    if (parts.length) setTerms((t) => [...new Set([...t, ...parts])]);
    setTermInput("");
  };

  /* ---- Status ---- */
  const [phase, setPhase] = useState<Phase>("idle");
  const [progress, setProgress] = useState<{ label: string; ratio: number } | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [dragOver, setDragOver] = useState(false);

  useEffect(() => {
    if (phase === "idle") return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    // Link di dalam aplikasi (riwayat, keluar) juga minta konfirmasi.
    setLeaveWarning(
      phase === "processing"
        ? "Unggahan sedang berjalan. Tinggalkan halaman ini?"
        : "Rekaman sedang berjalan. Tinggalkan halaman? Rekaman akan dihentikan; bagian yang sudah tersimpan tetap diproses.",
    );
    return () => {
      window.removeEventListener("beforeunload", warn);
      setLeaveWarning(null);
    };
  }, [phase]);

  /* ---- Alur unggah file ---- */
  async function startUpload() {
    if (!file || phase !== "idle") return;
    setPhase("processing");
    try {
      setProgress({ label: "Konversi audio", ratio: 0 });
      const res = await processAudio(file, (r) => setProgress({ label: "Konversi audio", ratio: r }));
      const id = await createMeeting({ ...input(), source: "upload", sourceName: file.name });
      const n = res.chunks.length;
      for (const [i, c] of res.chunks.entries()) {
        await uploadChunk(id, i, c, 0, (r) => setProgress({ label: `Unggah ${i + 1}/${n}`, ratio: (i + r) / n }));
      }
      await finalizeUpload(id, `${fmtMB(file.size)} → ${fmtMB(res.outBytes)} · ${n} potongan`);
      router.push(`/m/${id}`);
    } catch (e) {
      toast.error(`Gagal memproses: ${errMsg(e)}`);
      setPhase("idle");
      setProgress(null);
    }
  }

  /* ---- Alur rekam ---- */
  const recorder = useRef<MeetingRecorder | null>(null);
  const level = useRef(0);
  const rec = useRef({ meetingId: "", idx: 0, offset: 0, queue: Promise.resolve() as Promise<void> });
  const [includeTab, setIncludeTab] = useState(false);
  const tabSupported = useSyncExternalStore(noopSubscribe, canCaptureTab, () => false);
  const [elapsed, setElapsed] = useState(0);
  const [paused, setPaused] = useState(false);
  const [saved, setSaved] = useState(0);
  // Bagian yang gagal terunggah: disimpan di ref (untuk logika) + state (untuk tampilan).
  const failedRef = useRef<FailedPiece[]>([]);
  const [failed, setFailedState] = useState<FailedPiece[]>([]);
  const setFailed = (f: FailedPiece[]) => {
    failedRef.current = f;
    setFailedState(f);
  };

  async function uploadPiece(piece: File, offset: number) {
    const r = rec.current;
    const res = await processAudio(piece);
    for (const c of res.chunks) await uploadChunk(r.meetingId, r.idx++, c, offset);
    return res.durationSec;
  }

  async function handlePiece(piece: File) {
    const r = rec.current;
    const offset = r.offset;
    try {
      r.offset += await uploadPiece(piece, offset);
      setSaved((n) => n + 1);
    } catch (e) {
      r.offset += PIECE_SEC; // perkiraan agar timestamp potongan berikutnya tetap masuk akal
      setFailed([...failedRef.current, { file: piece, offset }]);
      toast.error(`Satu bagian rekaman gagal diunggah: ${errMsg(e)}. Akan dicoba lagi saat rekaman selesai.`);
    }
  }

  /** Coba unggah ulang bagian yang gagal; sisakan yang masih gagal. */
  async function retryFailed() {
    const remaining: FailedPiece[] = [];
    for (const [i, f] of failedRef.current.entries()) {
      setProgress({ label: `Mengunggah ulang bagian gagal ${i + 1}/${failedRef.current.length}`, ratio: i / failedRef.current.length });
      try {
        await uploadPiece(f.file, f.offset);
        setSaved((n) => n + 1);
      } catch {
        remaining.push(f);
      }
    }
    setFailed(remaining);
  }

  async function finishRecording() {
    setPhase("finishing");
    try {
      await finalizeUpload(rec.current.meetingId, undefined, input());
      setPhase("idle"); // lepas peringatan "tinggalkan halaman" sebelum pindah
      router.push(`/m/${rec.current.meetingId}`);
    } catch (e) {
      toast.error(errMsg(e));
      setPhase("review");
    }
  }

  async function startRecording() {
    if (phase !== "idle") return; // cegah ketuk ganda
    setPhase("starting");
    rec.current = { meetingId: "", idx: 0, offset: 0, queue: Promise.resolve() };
    setSaved(0);
    setFailed([]);
    setElapsed(0);
    const r = new MeetingRecorder({
      includeTab: includeTab && tabSupported,
      pieceSec: PIECE_SEC,
      onPiece: (piece) => {
        rec.current.queue = rec.current.queue.then(() => handlePiece(piece));
      },
      onLevel: (v) => (level.current = v),
      onTick: setElapsed,
      onWarning: (msg) => toast.warning(msg),
    });
    // Mikrofon dulu, baru rapat dibuat → izin ditolak tidak meninggalkan rapat kosong.
    try {
      await r.start();
    } catch (e) {
      toast.error(`Tidak bisa mulai merekam: ${errMsg(e)}`);
      setPhase("idle");
      return;
    }
    try {
      rec.current.meetingId = await createMeeting({ ...input(), source: "record" });
    } catch (e) {
      await r.stop();
      toast.error(`Tidak bisa membuat rapat: ${errMsg(e)}`);
      setPhase("idle");
      return;
    }
    if (includeTab && tabSupported && !r.tabAudio) toast.warning("Audio tab tidak ikut dibagikan — hanya mikrofon yang direkam.");
    recorder.current = r;
    setPaused(false);
    setPhase("recording");
  }

  async function stopRecording() {
    const r = recorder.current;
    if (!r) return;
    recorder.current = null;
    setPhase("finishing");
    setProgress({ label: "Menyimpan bagian terakhir", ratio: 0.5 });
    await r.stop();
    await rec.current.queue;
    if (failedRef.current.length) await retryFailed();
    if (failedRef.current.length) {
      toast.error("Ada bagian rekaman yang belum terunggah. Coba lagi atau unduh sebagai cadangan.");
      setPhase("review");
      return;
    }
    await finishRecording();
  }

  async function retryFromReview() {
    setPhase("finishing");
    await retryFailed();
    if (failedRef.current.length) {
      toast.error("Masih gagal. Cek koneksi lalu coba lagi.");
      setPhase("review");
    } else await finishRecording();
  }

  // Pindah halaman saat merekam: hentikan perekam & proses bagian yang sudah tersimpan
  // (tanpa ini mikrofon tetap menyala dan rapat macet di status "uploading").
  useEffect(() => {
    const state = rec;
    const active = recorder;
    return () => {
      const r = active.current;
      if (!r) return;
      active.current = null;
      void (async () => {
        await r.stop();
        await state.current.queue;
        if (state.current.meetingId) await finalizeUpload(state.current.meetingId).catch(() => undefined);
      })();
    };
  }, []);

  function togglePause() {
    const r = recorder.current;
    if (!r) return;
    if (r.paused) r.resume();
    else r.pause();
    setPaused(r.paused);
  }

  const busy = phase !== "idle";
  const recording = phase === "recording";

  return (
    <div className="space-y-5">
      <header>
        <Label>Rapat baru</Label>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">Rekam atau unggah</h1>
      </header>

      <div className="grid gap-5 md:grid-cols-2">
        {/* ---------- Perekam ---------- */}
        <Panel className="flex flex-col">
          <div className="flex items-center justify-between">
            <Label>Rekam</Label>
            {recording && (
              <span className={cn("label-mono flex items-center gap-2", paused ? "text-muted-foreground" : "text-signal")}>
                <span className={cn("size-2 rounded-full", paused ? "bg-muted-foreground" : "bg-signal animate-blink-dot")} />
                {paused ? "Jeda" : "Rec"}
              </span>
            )}
          </div>
          <div className="mt-6 font-dot text-6xl font-extrabold tracking-wider md:text-7xl">{fmtTime(elapsed)}</div>
          <div className="mt-6">
            <GlyphBars levelRef={level} active={recording && !paused} />
          </div>
          {tabSupported && (
            <div className="mt-6 flex items-center justify-between gap-3 border-t pt-4">
              <span className="text-sm">Sertakan audio tab (rapat online)</span>
              <Toggle on={includeTab} onChange={setIncludeTab} disabled={busy} label="Sertakan audio tab" />
            </div>
          )}
          <div className="mt-6 flex items-center gap-4">
            {recording ? (
              <>
                <button
                  onClick={stopRecording}
                  className="grid size-16 place-items-center rounded-full bg-signal text-signal-foreground"
                  aria-label="Selesai rekam"
                >
                  <Square className="size-5 fill-current" />
                </button>
                <button onClick={togglePause} className="grid size-12 place-items-center rounded-full border" aria-label={paused ? "Lanjut" : "Jeda"}>
                  {paused ? <Play className="size-4" /> : <Pause className="size-4" />}
                </button>
              </>
            ) : (
              <button
                onClick={startRecording}
                disabled={busy}
                className="grid size-16 place-items-center rounded-full bg-signal text-signal-foreground disabled:opacity-40"
                aria-label="Mulai rekam"
              >
                <Mic className="size-6" />
              </button>
            )}
            <div className="label-mono ml-auto text-right text-muted-foreground">
              {recording ? (
                <>{saved} bagian<br />tersimpan aman</>
              ) : (
                <>Tersimpan otomatis<br />tiap 10 menit</>
              )}
            </div>
          </div>
          {failed.length > 0 && (
            <div className="mt-4 space-y-2 rounded-2xl border border-signal/40 p-3">
              <div className="label-mono text-signal">Gagal terunggah — unduh sebagai cadangan</div>
              {failed.map((f) => (
                <FailedLink key={f.file.name + f.offset} file={f.file} />
              ))}
              {phase === "review" && (
                <div className="flex flex-wrap gap-2 pt-2">
                  <GhostButton onClick={retryFromReview}>
                    <RotateCw className="size-3.5" /> Coba unggah lagi
                  </GhostButton>
                  <GhostButton
                    onClick={() =>
                      confirm("Proses rapat tanpa bagian yang gagal? Pastikan sudah diunduh sebagai cadangan.") && finishRecording()
                    }
                  >
                    Proses tanpa bagian ini
                  </GhostButton>
                </div>
              )}
            </div>
          )}
        </Panel>

        {/* ---------- Unggah ---------- */}
        <Panel className="flex flex-col">
          <Label>Unggah file</Label>
          <label
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              if (!busy && e.dataTransfer.files[0]) setFile(e.dataTransfer.files[0]);
            }}
            className={cn(
              "dot-grid mt-4 flex flex-1 cursor-pointer flex-col items-center justify-center gap-3 rounded-3xl border-2 border-dashed p-8 text-center transition-colors hover:border-foreground/40",
              dragOver && "border-foreground/60",
              busy && "pointer-events-none opacity-40",
            )}
          >
            <input
              type="file"
              accept="audio/*,video/*,.m4a,.opus,.aac,.flac,.amr"
              className="hidden"
              onChange={(e) => {
                if (e.target.files?.[0]) setFile(e.target.files[0]);
                e.target.value = ""; // agar memilih file yang sama lagi tetap terdeteksi
              }}
            />
            <span className="grid size-14 place-items-center rounded-full border bg-card">
              <Upload className="size-5" />
            </span>
            <span className="label-mono">Pilih / seret file audio</span>
            <span className="text-xs text-muted-foreground">mp3 · m4a · wav · ogg · webm · mp4 — ukuran bebas</span>
          </label>
          {file && (
            <div className="mt-4 flex items-center gap-3 rounded-2xl bg-secondary p-3.5">
              <span className="grid size-10 place-items-center rounded-full bg-card">
                <FileAudio className="size-4" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium">{file.name}</div>
                <div className="label-mono mt-0.5 text-muted-foreground">{fmtMB(file.size)}</div>
              </div>
              <button onClick={() => setFile(null)} disabled={busy} className="text-muted-foreground hover:text-foreground" aria-label="Hapus file">
                <X className="size-4" />
              </button>
            </div>
          )}
        </Panel>
      </div>

      {/* Saat konversi/unggah berjalan, isian dikunci agar tidak berubah diam-diam (nilainya dibaca di akhir). */}
      <fieldset disabled={phase === "processing" || phase === "starting" || phase === "finishing"} className="min-w-0 space-y-5">
      {/* ---------- Detail ---------- */}
      <Panel className="space-y-4">
        <Label>Detail rapat</Label>
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Judul" hint="kosongkan = otomatis">
            <input className="field" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="mis. Rapat Mingguan Tim Produksi" />
          </Field>
          <Field label="Bahasa rapat">
            <div className="flex gap-2">
              {LANGS.map(([v, l]) => (
                <Pill key={l} active={language === v} onClick={() => setLanguage(v)} disabled={busy}>{l}</Pill>
              ))}
            </div>
          </Field>
        </div>
        <Field label="Konteks & peserta" hint="membantu notulen & ejaan nama">
          <textarea
            className="field min-h-20"
            value={context}
            onChange={(e) => setContext(e.target.value)}
            placeholder="Peserta: Andi (Kepala Produksi), Budi (Supervisor)… Agenda: evaluasi mingguan"
          />
        </Field>
        <Field label="Daftar istilah" hint="Enter atau koma untuk menambah">
          <div className="flex flex-wrap items-center gap-2 rounded-2xl border bg-background p-2">
            {terms.map((t) => (
              <span key={t} className="flex items-center gap-1.5 rounded-full bg-secondary px-3 py-1 text-sm">
                {t}
                <button type="button" onClick={() => setTerms((x) => x.filter((y) => y !== t))} aria-label={`Hapus ${t}`}>
                  <X className="size-3 text-muted-foreground" />
                </button>
              </span>
            ))}
            <input
              value={termInput}
              onChange={(e) => setTermInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === ",") {
                  e.preventDefault();
                  addTerm();
                }
              }}
              onBlur={addTerm}
              placeholder="Nama produk, singkatan, jargon…"
              className="min-w-40 flex-1 bg-transparent px-2 py-1 text-sm outline-none"
            />
          </div>
        </Field>
      </Panel>

      {/* ---------- Opsi ---------- */}
      <Panel>
        <Label>Hasil yang dibuat</Label>
        <div className="mt-2 divide-y">
          <OptionRow title="Notulen" desc="Ringkasan, peserta & peran, keputusan, action item" on={opts.minutes} onChange={setOpt("minutes")}>
            {opts.minutes && (
              <div className="flex gap-2">
                {["Indonesia", "English"].map((l) => (
                  <Pill key={l} active={minutesLang === l} onClick={() => setMinutesLang(l)}>{l === "Indonesia" ? "ID" : "EN"}</Pill>
                ))}
              </div>
            )}
          </OptionRow>
          <OptionRow title="Rapikan teks" desc="Dalam bahasa aslinya (campuran tetap campuran)" on={opts.tidy} onChange={setOpt("tidy")} />
          <OptionRow title="Label pembicara" badge="Perkiraan" desc="Nyalakan bila perlu nama per baris; bisa juga lewat Proses ulang nanti" on={opts.speakers} onChange={setOpt("speakers")} />
          <OptionRow title="Terjemahkan" desc="Dirapikan sekaligus, semua bagian campuran ikut diterjemahkan" on={opts.translate} onChange={setOpt("translate")}>
            {opts.translate && (
              <select value={translateTo} onChange={(e) => setTranslateTo(e.target.value)} className="field w-auto py-2">
                {TRANSLATE_TO.map((l) => <option key={l}>{l}</option>)}
              </select>
            )}
          </OptionRow>
          <div className="flex flex-wrap items-center justify-between gap-3 py-4">
            <div>
              <div className="font-medium">Model transkripsi</div>
              <div className="text-sm text-muted-foreground">
                {bestOnly
                  ? "Selalu model terbaik; menunggu lebih lama bila kuota habis"
                  : model === "whisper-large-v3"
                    ? "Model terbaik; dibantu model cepat bila kuota habis dan hasilnya meyakinkan"
                    : "Model cepat, sedikit kurang akurat"}
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Pill active={model === "whisper-large-v3-turbo"} onClick={() => { setModel("whisper-large-v3-turbo"); setBestOnly(false); }} disabled={busy}>Cepat</Pill>
              <Pill active={model === "whisper-large-v3" && !bestOnly} onClick={() => { setModel("whisper-large-v3"); setBestOnly(false); }} disabled={busy}>Akurat</Pill>
              <Pill active={bestOnly} onClick={() => { setModel("whisper-large-v3"); setBestOnly(true); }} disabled={busy}>Lebih akurat</Pill>
            </div>
          </div>
        </div>
      </Panel>
      </fieldset>

      {/* ---------- Aksi ---------- */}
      {progress && busy && phase !== "recording" && (
        <Panel className="space-y-4">
          <div className="flex items-baseline justify-between">
            <Label>{progress.label}</Label>
            <span className="font-dot text-3xl font-extrabold">{Math.round(progress.ratio * 100)}%</span>
          </div>
          <DotProgress value={progress.ratio} />
          <p className="text-sm text-muted-foreground">Jangan tutup halaman ini sampai unggahan selesai.</p>
        </Panel>
      )}
      {!recording && (
        <div className="flex justify-end">
          <PrimaryButton onClick={startUpload} disabled={!file || busy} className="w-full md:w-auto md:px-10">
            Mulai proses <ArrowRight className="size-4" />
          </PrimaryButton>
        </div>
      )}
    </div>
  );
}

/** Link unduh cadangan; object URL dibuat sekali dan dilepas saat tidak dipakai. */
function FailedLink({ file }: { file: File }) {
  const url = useMemo(() => URL.createObjectURL(file), [file]);
  useEffect(() => () => URL.revokeObjectURL(url), [url]);
  return (
    <a href={url} download={file.name} className="label-mono flex items-center gap-2 text-muted-foreground hover:text-foreground">
      <Download className="size-3.5" /> {file.name} · {fmtMB(file.size)}
    </a>
  );
}

function OptionRow(props: {
  title: string;
  desc: string;
  badge?: string;
  on: boolean;
  onChange: (v: boolean) => void;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-4 py-4">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2 font-medium">
          {props.title}
          {props.badge && <span className="label-mono rounded-full border px-2 py-0.5 text-[10px] text-muted-foreground">{props.badge}</span>}
        </div>
        <div className="text-sm text-muted-foreground">{props.desc}</div>
      </div>
      {props.children}
      <Toggle on={props.on} onChange={props.onChange} label={props.title} />
    </div>
  );
}
