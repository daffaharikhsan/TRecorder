"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import { RotateCw, Search, Trash2 } from "lucide-react";
import { deleteMeeting, finalizeUpload, renameMeeting, retryMeeting } from "@/app/(app)/actions";
import { CopyButton, DotProgress, GhostButton, Label, Panel, Pill } from "@/components/nd";
import type { StepResult } from "@/lib/pipeline";
import { fmtTime } from "@/lib/transcript";
import { cn } from "@/lib/utils";

export type MeetingViewData = {
  id: string;
  title: string;
  status: "uploading" | "processing" | "done" | "error";
  error: string | null;
  createdAt: string;
  durationSec: number | null;
  whisperModel: string;
  rawText: string | null;
  chunks: { idx: number; status: string; rawText: string | null; error: string | null }[];
  steps: { step: string; status: string; detail: string | null }[];
  segments: { id: number; startSec: number; endSec: number; text: string; flag: "ok" | "unclear" | "inaudible"; speakerLabel: string | null }[];
};

const STEP_LABELS: Record<string, string> = {
  convert: "Konversi & unggah",
  transcribe: "Transkripsi",
  cleanup: "Hapus audio",
};
const STEP_ORDER = ["convert", "transcribe", "speakers", "tidy", "minutes", "translate", "cleanup"];

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Menggerakkan pipeline: panggil satu langkah, segarkan data, ulangi sampai selesai. */
function useProcessing(id: string, active: boolean) {
  const router = useRouter();
  const [wait, setWait] = useState(0);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    (async () => {
      let failures = 0;
      while (!cancelled) {
        let r: StepResult | { state: "retry"; error?: string };
        try {
          const res = await fetch(`/api/meetings/${id}/step`, { method: "POST" });
          if (res.status === 401) return router.push("/login");
          r = await res.json();
        } catch {
          r = { state: "retry", error: "Koneksi terputus, mencoba lagi…" };
        }
        if (cancelled) return;
        router.refresh();

        if (r.state === "done" || r.state === "error" || r.state === "uploading") return setNote(null);
        if (r.state === "wait") {
          setNote("Menunggu kuota Groq");
          for (let s = r.waitSec; s > 0 && !cancelled; s--) {
            setWait(s);
            await sleep(1000);
          }
          setWait(0);
          setNote(null);
        } else if (r.state === "busy") {
          setNote("Sedang diproses di tab/perangkat lain");
          await sleep(5000);
        } else if (r.state === "retry") {
          failures++;
          setNote(r.error ?? "Terjadi gangguan, mencoba lagi…");
          await sleep(Math.min(30_000, 3000 * failures));
        } else {
          failures = 0;
          setNote(r.warning ? `Diulang: ${r.warning}` : null);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [id, active, router]);

  return { wait, note };
}

export function MeetingView({ data }: { data: MeetingViewData }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const { wait, note } = useProcessing(data.id, data.status === "processing");

  const total = data.chunks.length;
  const doneChunks = data.chunks.filter((c) => c.status === "done").length;
  const rawText = data.rawText ?? data.chunks.map((c) => c.rawText?.trim()).filter(Boolean).join(" ");
  const meta = [
    new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short" }).format(new Date(data.createdAt)),
    data.durationSec ? `Durasi ${fmtTime(data.durationSec)}` : null,
    data.whisperModel.replace("whisper-", "Whisper "),
  ]
    .filter(Boolean)
    .join(" · ");

  const act = (fn: () => Promise<unknown>) =>
    startTransition(async () => {
      try {
        await fn();
        router.refresh();
      } catch (e) {
        if (e instanceof Error && e.message === "NEXT_REDIRECT") throw e;
        toast.error(e instanceof Error ? e.message : String(e));
      }
    });

  return (
    <div className="space-y-5">
      <header className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div className="min-w-0 flex-1">
          <Label>{meta}</Label>
          <EditableTitle title={data.title} onSave={(t) => act(() => renameMeeting(data.id, t))} />
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => confirm(`Hapus "${data.title}" beserta transkripnya?`) && act(() => deleteMeeting(data.id))}
            disabled={pending}
            className="grid size-10 place-items-center rounded-full border text-signal disabled:opacity-40"
            aria-label="Hapus rapat"
          >
            <Trash2 className="size-4" />
          </button>
        </div>
      </header>

      {data.status === "uploading" && (
        <Panel className="space-y-4">
          <Label>Unggahan belum selesai</Label>
          <p className="text-sm text-muted-foreground">
            {total
              ? `${total} potongan audio sudah tersimpan. Rekaman/unggahan mungkin terputus — proses bagian yang sudah ada, atau hapus rapat ini.`
              : "Belum ada audio yang tersimpan untuk rapat ini."}
          </p>
          {total > 0 && (
            <GhostButton disabled={pending} onClick={() => act(() => finalizeUpload(data.id))}>
              Proses yang sudah terunggah
            </GhostButton>
          )}
        </Panel>
      )}

      {(data.status === "processing" || data.status === "error") && (
        <ProgressPanel data={data} done={doneChunks} total={total} wait={wait} note={note}>
          {data.status === "error" && (
            <GhostButton disabled={pending} onClick={() => act(() => retryMeeting(data.id))}>
              <RotateCw className="size-3.5" /> Coba lagi
            </GhostButton>
          )}
        </ProgressPanel>
      )}

      {data.segments.length > 0 && <Results data={data} rawText={rawText} />}
    </div>
  );
}

function EditableTitle({ title, onSave }: { title: string; onSave: (t: string) => void }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(title);
  if (!editing) {
    return (
      <h1
        className="mt-2 cursor-text text-3xl font-semibold tracking-tight break-words"
        title="Klik untuk ganti judul"
        onClick={() => {
          setValue(title);
          setEditing(true);
        }}
      >
        {title}
      </h1>
    );
  }
  const save = () => {
    setEditing(false);
    if (value.trim() && value.trim() !== title) onSave(value);
  };
  return (
    <input
      autoFocus
      value={value}
      onChange={(e) => setValue(e.target.value)}
      onBlur={save}
      onKeyDown={(e) => {
        if (e.key === "Enter") save();
        if (e.key === "Escape") setEditing(false);
      }}
      className="mt-2 w-full rounded-xl bg-transparent text-3xl font-semibold tracking-tight outline-none ring-1 ring-border"
    />
  );
}

function ProgressPanel({
  data,
  done,
  total,
  wait,
  note,
  children,
}: {
  data: MeetingViewData;
  done: number;
  total: number;
  wait: number;
  note: string | null;
  children?: React.ReactNode;
}) {
  const ratio = total ? done / total : 0;
  const steps = [...data.steps].sort((a, b) => STEP_ORDER.indexOf(a.step) - STEP_ORDER.indexOf(b.step));
  return (
    <div className="grid gap-5 md:grid-cols-[1fr_1.3fr]">
      <Panel className="flex flex-col justify-between">
        <Label>{data.status === "error" ? "Terhenti" : "Progres transkripsi"}</Label>
        <div className={cn("my-8 font-dot text-8xl font-extrabold", data.status === "error" && "text-signal")}>
          {Math.round(ratio * 100)}%
        </div>
        <DotProgress value={ratio} />
        <p className="mt-6 text-sm text-muted-foreground">
          Tab boleh ditutup. Proses lanjut otomatis saat rapat ini dibuka lagi, dari perangkat mana pun.
        </p>
      </Panel>
      <Panel>
        <Label>Langkah</Label>
        <ol className="mt-3">
          {steps.map((s) => (
            <li key={s.step} className="flex items-center gap-4 border-b py-3.5 last:border-0">
              <span className="flex gap-1" aria-hidden>
                {[0, 1, 2].map((d) => (
                  <span
                    key={d}
                    className={cn(
                      "size-1.5 rounded-full",
                      s.status === "done" && "bg-foreground",
                      (s.status === "pending" || s.status === "skipped") && "bg-foreground/15",
                      s.status === "running" && "bg-signal animate-blink-dot",
                      s.status === "error" && "bg-signal",
                    )}
                    style={s.status === "running" ? { animationDelay: `${d * 0.2}s` } : undefined}
                  />
                ))}
              </span>
              <span className={cn("flex-1", s.status === "pending" && "text-muted-foreground")}>{STEP_LABELS[s.step] ?? s.step}</span>
              <span className={cn("label-mono text-right", s.status === "running" || s.status === "error" ? "text-signal" : "text-muted-foreground")}>
                {s.status === "pending" ? "—" : s.detail || (s.status === "done" ? "Selesai" : "")}
              </span>
            </li>
          ))}
        </ol>
        {(note || wait > 0) && (
          <div className="label-mono mt-4 flex items-center justify-between gap-3 rounded-2xl bg-secondary px-4 py-3 text-muted-foreground">
            <span>{note}</span>
            {wait > 0 && <span className="font-dot text-base text-foreground">{fmtTime(wait, false)}</span>}
          </div>
        )}
        {data.status === "error" && (
          <div className="mt-4 space-y-3">
            <p className="text-sm text-signal">{data.error}</p>
            {children}
          </div>
        )}
      </Panel>
    </div>
  );
}

const TABS = ["Transkrip", "Teks asli"] as const;

function Results({ data, rawText }: { data: MeetingViewData; rawText: string }) {
  const [tab, setTab] = useState<(typeof TABS)[number]>("Transkrip");
  const spoken = data.segments.filter((s) => s.flag !== "inaudible");
  return (
    <>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Durasi" value={data.durationSec ? fmtTime(data.durationSec).slice(0, 5) : "—"} />
        <Stat label="Segmen" value={String(spoken.length)} />
        <Stat label="Kurang jelas" value={String(data.segments.filter((s) => s.flag === "unclear").length)} signal />
        <Stat label="Tidak terdengar" value={String(data.segments.filter((s) => s.flag === "inaudible").length)} signal />
      </div>
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:px-0">
        {TABS.map((t) => (
          <Pill key={t} active={tab === t} onClick={() => setTab(t)}>{t}</Pill>
        ))}
      </div>
      {tab === "Transkrip" ? <TranscriptTab segments={data.segments} /> : <RawTab text={rawText} partial={data.status !== "done"} />}
    </>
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

function RawTab({ text, partial }: { text: string; partial: boolean }) {
  return (
    <Panel>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Label>Output Whisper apa adanya</Label>
          <p className="mt-1 text-sm text-muted-foreground">
            Tanpa timestamp, tanpa perapian, tanpa penanda.{partial && " Masih bertambah selama proses berjalan."}
          </p>
        </div>
        <CopyButton text={text} big />
      </div>
      <p className="mt-5 whitespace-pre-wrap rounded-2xl bg-secondary p-5 leading-relaxed">{text}</p>
    </Panel>
  );
}

function TranscriptTab({ segments }: { segments: MeetingViewData["segments"] }) {
  const [q, setQ] = useState("");
  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return needle ? segments.filter((s) => s.text.toLowerCase().includes(needle)) : segments;
  }, [q, segments]);
  const copyText = segments
    .map((s) => `[${fmtTime(s.startSec)}] ${s.flag === "inaudible" ? "[tidak terdengar]" : s.text}${s.flag === "unclear" ? " [kurang jelas]" : ""}`)
    .join("\n");
  const long = (segments.at(-1)?.startSec ?? 0) >= 3600;

  return (
    <Panel>
      <div className="flex items-center gap-3">
        <div className="flex flex-1 items-center gap-2 rounded-full border bg-background px-4 py-2.5">
          <Search className="size-4 shrink-0 text-muted-foreground" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari di transkrip…" className="w-full bg-transparent text-sm outline-none" />
        </div>
        <CopyButton text={copyText} />
      </div>
      <div className="label-mono mt-4 flex flex-wrap gap-x-5 gap-y-1 text-muted-foreground">
        <span className="flex items-center gap-2"><span className="w-4 border-b-2 border-dotted border-signal" /> Kurang jelas</span>
        <span className="flex items-center gap-2"><span className="size-2 rounded-full border border-dashed border-foreground/60" /> Tidak terdengar</span>
      </div>
      <div className="mt-4 divide-y">
        {shown.map((s) => (
          <div key={s.id} className={cn("grid gap-3 py-3", long ? "grid-cols-[5.5rem_1fr]" : "grid-cols-[4.5rem_1fr]")}>
            <span className="label-mono pt-1 text-muted-foreground">{fmtTime(s.startSec, long)}</span>
            {s.flag === "inaudible" ? (
              <span className="label-mono w-fit rounded-full border border-dashed px-3 py-1 text-muted-foreground">
                [Tidak terdengar ~{Math.round(s.endSec - s.startSec)} dtk]
              </span>
            ) : (
              <div>
                {s.speakerLabel && <div className="label-mono mb-1 text-muted-foreground">~ {s.speakerLabel}</div>}
                <span className={cn("leading-relaxed", s.flag === "unclear" && "underline decoration-signal decoration-dotted decoration-2 underline-offset-4")}>
                  <Highlight text={s.text} q={q} />
                </span>
                {s.flag === "unclear" && (
                  <span className="label-mono ml-2 rounded-full border border-signal/50 px-2 py-0.5 text-[10px] text-signal">Kurang jelas</span>
                )}
              </div>
            )}
          </div>
        ))}
        {!shown.length && <p className="py-6 text-sm text-muted-foreground">Tidak ada yang cocok.</p>}
      </div>
    </Panel>
  );
}

function Highlight({ text, q }: { text: string; q: string }) {
  const needle = q.trim();
  if (!needle) return <>{text}</>;
  const parts = text.split(new RegExp(`(${needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})`, "gi"));
  return (
    <>
      {parts.map((p, i) =>
        p.toLowerCase() === needle.toLowerCase() ? (
          <mark key={i} className="rounded bg-signal/25 text-foreground">{p}</mark>
        ) : (
          <span key={i}>{p}</span>
        ),
      )}
    </>
  );
}
