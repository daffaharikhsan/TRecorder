"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import { Check, Download, RotateCw, Search, Sparkles, Trash2, TriangleAlert, X } from "lucide-react";
import {
  deleteMeeting,
  finalizeUpload,
  renameMeeting,
  reprocessMeeting,
  retryMeeting,
  toggleActionItem,
} from "@/app/(app)/actions";
import { CopyButton, DotProgress, Field, GhostButton, Label, Panel, Pill, PrimaryButton, Toggle } from "@/components/nd";
import { TRANSLATE_TO } from "@/components/new-meeting";
import type { MeetingOptions, StepState } from "@/db/schema";
import { type ExportData, type ExportMinutes, minutesMarkdown, namesOf, participantLines, transcriptText } from "@/lib/export-text";
import type { StepResult } from "@/lib/pipeline";
import { fmtTime } from "@/lib/transcript";
import { cn } from "@/lib/utils";

export type MeetingViewData = Omit<ExportData, "segments" | "minutes"> & {
  id: string;
  status: "uploading" | "processing" | "done" | "error";
  error: string | null;
  whisperModel: string;
  rawText: string | null;
  context: string | null;
  glossary: string | null;
  options: MeetingOptions;
  chunks: { idx: number; status: string; rawText: string | null; error: string | null }[];
  steps: { step: string; status: string; detail: string | null; state: StepState | null }[];
  segments: (ExportData["segments"][number] & { id: number })[];
  minutes: (Omit<ExportMinutes, "actionItems"> & { actionItems: (ExportMinutes["actionItems"][number] & { id: number })[] }) | null;
};

const STEP_LABELS: Record<string, string> = {
  convert: "Konversi & unggah",
  transcribe: "Transkripsi",
  speakers: "Perkiraan pembicara",
  tidy: "Rapikan teks",
  minutes: "Notulen",
  translate: "Terjemahan",
  cleanup: "Hapus audio",
};
const STEP_ORDER = ["convert", "transcribe", "cleanup", "speakers", "tidy", "minutes", "translate"];
type LlmStep = "speakers" | "tidy" | "minutes" | "translate";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const errText = (e: unknown) => (e instanceof Error ? e.message : String(e));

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
          const body = await res.json().catch(() => null);
          // Respons tak dikenal (mis. halaman error dari infrastruktur) → jeda lalu coba lagi, jangan berputar cepat.
          r = res.ok && body?.state ? body : { state: "retry", error: body?.error };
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
  const [reprocess, setReprocess] = useState(false);
  const { wait, note } = useProcessing(data.id, data.status === "processing");

  const total = data.chunks.length;
  const rawText = data.rawText ?? data.chunks.map((c) => c.rawText?.trim()).filter(Boolean).join(" ");
  const meta = [
    new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta" }).format(new Date(data.createdAt)),
    data.durationSec ? `Durasi ${fmtTime(data.durationSec)}` : null,
    data.whisperModel.replace("whisper-", "Whisper "),
  ]
    .filter(Boolean)
    .join(" · ");
  const canReprocess = (data.status === "done" || data.status === "error") && data.segments.length > 0;

  const act = (fn: () => Promise<unknown>, after?: () => void) =>
    startTransition(async () => {
      try {
        await fn();
        after?.();
        router.refresh();
      } catch (e) {
        if (e instanceof Error && e.message === "NEXT_REDIRECT") throw e;
        toast.error(errText(e));
      }
    });

  return (
    <div className="space-y-5">
      <header className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div className="min-w-0 flex-1">
          <Label>{meta}</Label>
          <EditableTitle title={data.title} onSave={(t) => act(() => renameMeeting(data.id, t))} />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {data.segments.length > 0 && <DownloadMenu id={data.id} />}
          {canReprocess && (
            <GhostButton disabled={pending} onClick={() => setReprocess(true)}>
              <Sparkles className="size-3.5" /> Proses ulang
            </GhostButton>
          )}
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
        <ProgressPanel data={data} wait={wait} note={note}>
          {data.status === "error" && (
            <GhostButton disabled={pending} onClick={() => act(() => retryMeeting(data.id))}>
              <RotateCw className="size-3.5" /> Coba lagi
            </GhostButton>
          )}
        </ProgressPanel>
      )}

      {data.status === "done" && data.error && (
        <div className="flex items-start gap-3 rounded-3xl border border-signal/40 px-5 py-4 text-sm">
          <TriangleAlert className="mt-0.5 size-4 shrink-0 text-signal" />
          <div className="flex-1">
            <div>{data.error}</div>
            <div className="mt-1 text-muted-foreground">Transkrip aman. Coba lagi lewat “Proses ulang”.</div>
          </div>
        </div>
      )}

      {data.segments.length > 0 && (
        <Results data={data} rawText={rawText} onToggle={(id, done) => act(() => toggleActionItem(id, done))} />
      )}

      {reprocess && (
        <ReprocessDialog
          data={data}
          onClose={() => setReprocess(false)}
          busy={pending}
          onSubmit={(input) => act(() => reprocessMeeting(data.id, input), () => setReprocess(false))}
        />
      )}
    </div>
  );
}

function DownloadMenu({ id }: { id: string }) {
  const items = [
    ["docx", "Word (.docx)", "Notulen + teks"],
    ["md", "Markdown", "Notulen + teks"],
    ["txt", "Teks (.txt)", "Transkrip ber-timestamp"],
    ["srt", "Subtitle (.srt)", "Transkrip ber-timestamp"],
  ] as const;
  return (
    <details className="group relative">
      <summary className="flex h-10 cursor-pointer list-none items-center gap-2 rounded-full border px-4 text-sm [&::-webkit-details-marker]:hidden">
        <Download className="size-3.5" /> Unduh
      </summary>
      <div className="absolute right-0 z-20 mt-2 w-60 overflow-hidden rounded-2xl border bg-popover p-1 shadow-xl">
        {items.map(([f, label, desc]) => (
          <a
            key={f}
            href={`/api/meetings/${id}/export?format=${f}`}
            onClick={(e) => e.currentTarget.closest("details")?.removeAttribute("open")}
            className="block rounded-xl px-3 py-2.5 hover:bg-secondary"
          >
            <div className="text-sm">{label}</div>
            <div className="label-mono text-muted-foreground">{desc}</div>
          </a>
        ))}
      </div>
    </details>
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
        role="button"
        tabIndex={0}
        onClick={() => {
          setValue(title);
          setEditing(true);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            setValue(title);
            setEditing(true);
          }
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

/** Progres gabungan semua langkah aktif; transkripsi diberi bobot lebih besar. */
function overallProgress(data: MeetingViewData) {
  const total = data.chunks.length;
  const doneChunks = data.chunks.filter((c) => c.status === "done").length;
  let sum = 0;
  let weight = 0;
  for (const s of data.steps) {
    if (s.status === "skipped") continue;
    const w = s.step === "transcribe" ? 3 : s.step === "cleanup" ? 0.2 : 1;
    let f = 0;
    if (s.status === "done" || s.status === "error") f = 1;
    else if (s.step === "transcribe") f = total ? doneChunks / total : 0;
    else if (s.state?.n) f = Math.min(0.95, s.state.i / (s.state.n + (s.step === "minutes" && s.state.n > 1 ? 1 : 0)));
    sum += f * w;
    weight += w;
  }
  return weight ? sum / weight : 0;
}

function ProgressPanel({
  data,
  wait,
  note,
  children,
}: {
  data: MeetingViewData;
  wait: number;
  note: string | null;
  children?: React.ReactNode;
}) {
  const ratio = overallProgress(data);
  const steps = data.steps
    .filter((s) => s.status !== "skipped")
    .sort((a, b) => STEP_ORDER.indexOf(a.step) - STEP_ORDER.indexOf(b.step));
  return (
    <div className="grid gap-5 md:grid-cols-[1fr_1.3fr]">
      <Panel className="flex flex-col justify-between">
        <Label>{data.status === "error" ? "Terhenti" : "Progres"}</Label>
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
                      s.status === "pending" && "bg-foreground/15",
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

type Tab = "Notulen" | "Teks rapi" | "Transkrip" | "Teks asli" | "Terjemahan";

function Results({
  data,
  rawText,
  onToggle,
}: {
  data: MeetingViewData;
  rawText: string;
  onToggle: (id: number, done: boolean) => void;
}) {
  const tabs: Tab[] = [
    ...(data.minutes ? (["Notulen"] as const) : []),
    ...(data.translation ? (["Terjemahan"] as const) : []),
    ...(data.tidy ? (["Teks rapi"] as const) : []),
    "Transkrip",
    "Teks asli",
  ];
  const [picked, setTab] = useState<Tab | null>(null);
  const tab = picked && tabs.includes(picked) ? picked : tabs[0];
  const names = useMemo(() => namesOf(data.participants), [data.participants]);
  const speakers = new Set(data.segments.map((s) => s.speakerLabel).filter(Boolean)).size;

  return (
    <>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Durasi" value={data.durationSec ? fmtTime(data.durationSec).slice(0, 5) : "—"} />
        <Stat label="Pembicara" value={speakers ? `~${speakers}` : "—"} />
        <Stat label="Action item" value={data.minutes ? String(data.minutes.actionItems.length) : "—"} />
        <Stat label="Kurang jelas" value={String(data.segments.filter((s) => s.flag !== "ok").length)} signal />
      </div>
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:px-0">
        {tabs.map((t) => (
          <Pill key={t} active={tab === t} onClick={() => setTab(t)}>
            {t}
          </Pill>
        ))}
      </div>
      {tab === "Notulen" && data.minutes && <MinutesTab data={data} minutes={data.minutes} onToggle={onToggle} />}
      {tab === "Teks rapi" && data.tidy && (
        <TextTab label="Teks rapi" hint="Paragraf & tanda baca dirapikan, isi tidak diringkas." text={data.tidy} />
      )}
      {tab === "Transkrip" && <TranscriptTab data={data} names={names} />}
      {tab === "Teks asli" && <RawTab text={rawText} partial={data.status !== "done"} />}
      {tab === "Terjemahan" && data.translation && (
        <TextTab label={`Terjemahan · ${data.translation.lang ?? ""}`} hint="Dirapikan & diterjemahkan dari transkrip; nama dan istilah dibiarkan asli." text={data.translation.content} />
      )}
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

function ConfirmTag() {
  return <span className="label-mono ml-2 rounded-full border border-signal/50 px-2 py-0.5 text-[10px] text-signal">Perlu konfirmasi</span>;
}

function MinutesTab({
  data,
  minutes: m,
  onToggle,
}: {
  data: MeetingViewData;
  minutes: NonNullable<MeetingViewData["minutes"]>;
  onToggle: (id: number, done: boolean) => void;
}) {
  const people = data.participants.filter((p) => p.name || p.role);
  const copy = minutesMarkdown(m, participantLines(data));
  return (
    <div className="grid gap-5 lg:grid-cols-[1.6fr_1fr]">
      <div className="space-y-5">
        <Panel>
          <div className="flex items-start justify-between gap-3">
            <Label>Ringkasan</Label>
            <CopyButton text={`# ${data.title}\n\n${copy}`} />
          </div>
          <p className="mt-3 whitespace-pre-wrap leading-relaxed">{m.summary}</p>
        </Panel>
        {m.topics.length > 0 && (
          <Panel>
            <Label>Pembahasan</Label>
            <div className="mt-3 divide-y">
              {m.topics.map((t, i) => (
                <div key={i} className="py-4 first:pt-1 last:pb-0">
                  <div className="font-medium">
                    <span className="label-mono mr-3 text-muted-foreground">{String(i + 1).padStart(2, "0")}</span>
                    {t.title}
                  </div>
                  <ul className="mt-2 list-disc space-y-1 pl-10 text-sm text-muted-foreground marker:text-foreground/30">
                    {t.points.map((p, j) => (
                      <li key={j}>{p}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </Panel>
        )}
        {m.decisions.length > 0 && (
          <Panel>
            <Label>Keputusan</Label>
            <ul className="mt-3 space-y-2.5">
              {m.decisions.map((d, i) => (
                <li key={i} className="flex gap-3">
                  <Check className="mt-1 size-4 shrink-0 text-muted-foreground" />
                  <span>
                    {d.text}
                    {d.needsConfirmation && <ConfirmTag />}
                  </span>
                </li>
              ))}
            </ul>
          </Panel>
        )}
      </div>
      <div className="space-y-5">
        <Panel>
          <Label>Action item</Label>
          {m.actionItems.length ? (
            <ul className="mt-3 divide-y">
              {m.actionItems.map((a) => (
                <li key={a.id} className="flex gap-3 py-3 first:pt-1">
                  <button
                    role="checkbox"
                    aria-checked={a.done}
                    aria-label={a.task}
                    onClick={() => onToggle(a.id, !a.done)}
                    className={cn(
                      "mt-0.5 grid size-5 shrink-0 place-items-center rounded-md border",
                      a.done && "border-foreground bg-foreground text-background",
                    )}
                  >
                    {a.done && <Check className="size-3.5" />}
                  </button>
                  <div className="min-w-0">
                    <div className={cn(a.done && "text-muted-foreground line-through")}>
                      {a.task}
                      {a.needsConfirmation && <ConfirmTag />}
                    </div>
                    <div className="label-mono mt-1 text-muted-foreground">
                      {[a.pic && `PIC ${a.pic}`, a.due].filter(Boolean).join(" · ") || "PIC belum jelas"}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-sm text-muted-foreground">Tidak ada action item yang tertangkap.</p>
          )}
        </Panel>
        {people.length > 0 && (
          <Panel>
            <Label className="flex items-center gap-2">
              Peserta <span className="rounded-full bg-secondary px-2 py-0.5 text-[10px]">Perkiraan</span>
            </Label>
            <ul className="mt-3 space-y-2.5">
              {people.map((p, i) => (
                <li key={i} className="flex items-baseline justify-between gap-3">
                  <span>{p.name ?? p.speakerLabel}</span>
                  <span className="label-mono text-right text-muted-foreground">{p.role ?? "—"}</span>
                </li>
              ))}
            </ul>
            <p className="mt-4 text-xs text-muted-foreground">Ditebak dari isi percakapan, bukan dari suara.</p>
          </Panel>
        )}
        {m.openQuestions.length > 0 && (
          <Panel>
            <Label>Pertanyaan terbuka</Label>
            <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm">
              {m.openQuestions.map((q, i) => (
                <li key={i}>{q}</li>
              ))}
            </ul>
          </Panel>
        )}
      </div>
    </div>
  );
}

function TextTab({ label, hint, text }: { label: string; hint: string; text: string }) {
  return (
    <Panel>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Label>{label}</Label>
          <p className="mt-1 text-sm text-muted-foreground">{hint}</p>
        </div>
        <CopyButton text={text} big />
      </div>
      <div className="mt-5 space-y-4 leading-relaxed">
        {text.split(/\n\s*\n/).map((p, i) => (
          <p key={i} className="whitespace-pre-wrap">
            <MarkedText text={p.trim()} />
          </p>
        ))}
      </div>
    </Panel>
  );
}

/** Sorot penanda [kurang jelas]/[tidak terdengar]/(perlu konfirmasi) di teks LLM. */
function MarkedText({ text }: { text: string }) {
  const parts = text.split(/(\[kurang jelas\]|\[tidak terdengar\]|\(perlu konfirmasi\))/gi);
  return (
    <>
      {parts.map((p, i) =>
        i % 2 ? (
          <span key={i} className="label-mono mx-0.5 rounded-full border border-dashed border-signal/60 px-2 py-0.5 text-[10px] text-signal">
            {p}
          </span>
        ) : (
          <span key={i}>{p}</span>
        ),
      )}
    </>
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

function TranscriptTab({ data, names }: { data: MeetingViewData; names: Record<string, string> }) {
  const segments = data.segments;
  const [q, setQ] = useState("");
  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return needle
      ? segments.filter((s) => (s.text + " " + (s.speakerLabel ? names[s.speakerLabel] ?? "" : "")).toLowerCase().includes(needle))
      : segments;
  }, [q, segments, names]);
  const long = (segments.at(-1)?.startSec ?? 0) >= 3600;

  return (
    <Panel>
      <div className="flex items-center gap-3">
        <div className="flex flex-1 items-center gap-2 rounded-full border bg-background px-4 py-2.5">
          <Search className="size-4 shrink-0 text-muted-foreground" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari di transkrip…" className="w-full bg-transparent text-sm outline-none" />
        </div>
        <CopyButton text={transcriptText(data)} />
      </div>
      <div className="label-mono mt-4 flex flex-wrap gap-x-5 gap-y-1 text-muted-foreground">
        <span className="flex items-center gap-2"><span className="w-4 border-b-2 border-dotted border-signal" /> Kurang jelas</span>
        <span className="flex items-center gap-2"><span className="size-2 rounded-full border border-dashed border-foreground/60" /> Tidak terdengar</span>
        {segments.some((s) => s.speakerLabel) && <span>~ Nama = perkiraan dari teks</span>}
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
                {s.speakerLabel && <div className="label-mono mb-1 text-muted-foreground">~ {names[s.speakerLabel] ?? s.speakerLabel}</div>}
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

type ReprocessInput = Parameters<typeof reprocessMeeting>[1];

function ReprocessDialog({
  data,
  busy,
  onClose,
  onSubmit,
}: {
  data: MeetingViewData;
  busy: boolean;
  onClose: () => void;
  onSubmit: (input: ReprocessInput) => void;
}) {
  const [steps, setSteps] = useState<Record<LlmStep, boolean>>({
    speakers: false,
    tidy: false,
    minutes: true,
    translate: false,
  });
  const [minutesLang, setMinutesLang] = useState(data.options.minutesLang);
  const [translateTo, setTranslateTo] = useState(data.options.translateTo ?? "Indonesia");
  const [context, setContext] = useState(data.context ?? "");
  const [glossary, setGlossary] = useState(data.glossary ?? "");
  const set = (k: LlmStep) => (v: boolean) => setSteps((s) => ({ ...s, [k]: v }));
  const rows: [LlmStep, string, string][] = [
    ["minutes", "Notulen", "Ringkasan, peserta, keputusan, action item"],
    ["tidy", "Rapikan teks", "Dalam bahasa aslinya"],
    ["speakers", "Label pembicara", "Perkiraan dari pola percakapan"],
    ["translate", "Terjemahan", "Dirapikan sekaligus diterjemahkan"],
  ];

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 grid place-items-end bg-black/60 backdrop-blur-sm md:place-items-center" onClick={onClose}>
      <div
        role="dialog"
        aria-modal
        aria-label="Proses ulang"
        onClick={(e) => e.stopPropagation()}
        className="max-h-[92dvh] w-full overflow-y-auto rounded-t-[28px] border bg-card p-6 md:max-w-lg md:rounded-[28px]"
      >
        <div className="flex items-center justify-between">
          <Label>Proses ulang</Label>
          <button onClick={onClose} aria-label="Tutup" className="grid size-8 place-items-center rounded-full border">
            <X className="size-4" />
          </button>
        </div>
        <p className="mt-2 text-sm text-muted-foreground">
          Memakai transkrip yang sudah ada. Hasil lama dari langkah yang dipilih akan diganti.
        </p>
        <div className="mt-4 divide-y">
          {rows.map(([k, title, desc]) => (
            <div key={k} className="flex items-center justify-between gap-4 py-3.5">
              <div>
                <div className="font-medium">{title}</div>
                <div className="text-sm text-muted-foreground">{desc}</div>
                {k === "minutes" && steps.minutes && (
                  <div className="mt-2 flex gap-2">
                    {(["Indonesia", "English"] as const).map((l) => (
                      <Pill key={l} active={minutesLang === l} onClick={() => setMinutesLang(l)}>
                        {l === "Indonesia" ? "ID" : "EN"}
                      </Pill>
                    ))}
                  </div>
                )}
                {k === "translate" && steps.translate && (
                  <select value={translateTo} onChange={(e) => setTranslateTo(e.target.value)} className="field mt-2 w-auto py-2">
                    {TRANSLATE_TO.map((l) => (
                      <option key={l}>{l}</option>
                    ))}
                  </select>
                )}
              </div>
              <Toggle on={steps[k]} onChange={set(k)} label={title} />
            </div>
          ))}
        </div>
        <div className="mt-4 space-y-4">
          <Field label="Konteks rapat" hint="Agenda, nama peserta & jabatan — membantu notulen dan tebakan pembicara">
            <textarea value={context} onChange={(e) => setContext(e.target.value)} rows={3} className="field resize-y" />
          </Field>
          <Field label="Istilah khusus" hint="Pisahkan dengan koma">
            <input value={glossary} onChange={(e) => setGlossary(e.target.value)} className="field" />
          </Field>
        </div>
        <PrimaryButton
          className="mt-6 w-full"
          disabled={busy || !Object.values(steps).some(Boolean)}
          onClick={() =>
            onSubmit({ steps, minutesLang, translateTo, context, glossary: glossary.split(",").map((t) => t.trim()).filter(Boolean) })
          }
        >
          {busy ? "Memulai…" : "Proses ulang"}
        </PrimaryButton>
      </div>
    </div>
  );
}
