import "server-only";
import { and, asc, between, eq, inArray, isNotNull, sql } from "drizzle-orm";
import { del, get } from "@vercel/blob";
import { db } from "@/db";
import {
  actionItems,
  audioChunks,
  decisions,
  documents,
  glossaryTerms,
  meetings,
  minutes,
  participants,
  processingSteps,
  segments,
  topics,
  type Speaker,
  type SpeechRegion,
  type StepState,
} from "@/db/schema";
import { RateLimited, WHISPER_BEST, WHISPER_TURBO, isBackupModel, transcribeAudio } from "./groq";
import {
  batchBudget,
  condenseContext,
  finalMinutes,
  labelSpeakers,
  minutesNotes,
  tidyText,
  translateText,
  type MeetingContext,
  type Minutes,
} from "./llm";
import { BRIEF_MIN_CHARS, batchLines, paragraphs, transcriptLines, type SegLike } from "./llm-text";
import { buildWhisperPrompt, findInaudible, flagFor, hasCjk, turboAcceptable } from "./transcript";
import { toTaiwan } from "./zh";

/**
 * Pipeline digerakkan workflow di server (src/workflows/process-meeting.ts): setiap panggilan mengerjakan SATU unit kerja
 * (satu potongan audio / satu bagian teks untuk LLM) agar selalu di bawah batas
 * durasi fungsi Vercel dan batas token/menit Groq. Status tersimpan di database,
 * jadi bisa dilanjutkan kapan saja.
 */
export type StepResult =
  | { state: "uploading" }
  | { state: "working"; warning?: string }
  | { state: "busy" }
  | { state: "wait"; waitSec: number }
  | { state: "done" }
  | { state: "error"; error: string };

type StepKey = (typeof processingSteps.$inferInsert)["step"];
type StepStatus = NonNullable<(typeof processingSteps.$inferInsert)["status"]>;
type Meeting = typeof meetings.$inferSelect;

export const LLM_STEPS = ["speakers", "tidy", "minutes", "translate"] as const;
export type LlmStep = (typeof LLM_STEPS)[number];

const MAX_ATTEMPTS = 3;
const SEG_STRIDE = 100_000; // idx segmen = idx potongan × stride + urutan

export async function setStep(meetingId: string, step: StepKey, status: StepStatus, detail?: string | null) {
  const now = new Date();
  const times = {
    startedAt: status === "running" ? now : undefined,
    finishedAt: status === "done" || status === "error" || status === "skipped" ? now : undefined,
  };
  await db
    .insert(processingSteps)
    .values({ meetingId, step, status, detail, ...times })
    .onConflictDoUpdate({
      target: [processingSteps.meetingId, processingSteps.step],
      set: { status, ...(detail !== undefined && { detail }), ...times },
    });
}

async function readBlob(url: string) {
  const res = await get(url, { access: "private", useCache: false });
  if (!res || res.statusCode !== 200) throw new Error("Audio tidak ditemukan di penyimpanan");
  return Buffer.from(await new Response(res.stream).arrayBuffer());
}

const splitTerms = (s: string | null) => (s ?? "").split(/[,\n]/).map((t) => t.trim()).filter(Boolean);
/** Ditampilkan di halaman rapat selama workflow tidur menunggu kuota. */
const waitDetail = (waitSec: number) =>
  `Menunggu kuota Groq · lanjut ±${new Intl.DateTimeFormat("id-ID", { timeStyle: "short", timeZone: "Asia/Jakarta" }).format(
    Date.now() + waitSec * 1000,
  )} WIB`;
const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e));

export async function runStep(meetingId: string): Promise<StepResult> {
  const meeting = await db.query.meetings.findFirst({ where: eq(meetings.id, meetingId) });
  if (!meeting) return { state: "error", error: "Rapat tidak ditemukan" };
  if (meeting.status === "uploading") return { state: "uploading" };
  if (meeting.status === "done") return { state: "done" };
  if (meeting.status === "error") return { state: "error", error: meeting.error ?? "Gagal" };

  // 1) Transkripsi per potongan
  const chunks = await db
    .select({ idx: audioChunks.idx, status: audioChunks.status, rawText: audioChunks.rawText })
    .from(audioChunks)
    .where(eq(audioChunks.meetingId, meetingId))
    .orderBy(asc(audioChunks.idx));
  if (chunks.some((c) => c.status !== "done")) return transcribeNext(meeting, chunks);

  // 2) Gabungkan teks asli + hapus audio (sekali saja)
  const transcribe = await db.query.processingSteps.findFirst({
    where: and(eq(processingSteps.meetingId, meetingId), eq(processingSteps.step, "transcribe")),
  });
  if (transcribe?.status !== "done") {
    await finalizeTranscript(meetingId, chunks, transcribe?.state?.turboUsed?.length ?? 0);
    return { state: "working" };
  }

  // 3) Langkah LLM, satu bagian per panggilan
  const llm = await runLlm(meeting);
  if (llm) return llm;

  // 4) Selesai — kumpulkan peringatan dari langkah yang gagal
  const all = await db
    .select({ step: processingSteps.step, status: processingSteps.status, detail: processingSteps.detail, state: processingSteps.state })
    .from(processingSteps)
    .where(eq(processingSteps.meetingId, meetingId));
  const notes = [
    ...all.filter((f) => f.status === "error").map((f) => `${STEP_NAMES[f.step] ?? f.step}: ${f.detail}`),
    ...all
      .filter((f) => f.status === "done" && f.state?.backup)
      .map((f) => `${STEP_NAMES[f.step] ?? f.step}: dibuat dengan model cadangan karena kuota harian habis — bisa diproses ulang besok`),
  ];
  const warning = notes.join("\n") || null;
  await db.update(meetings).set({ status: "done", error: warning }).where(eq(meetings.id, meetingId));
  return { state: "done" };
}

const STEP_NAMES: Record<string, string> = {
  speakers: "Perkiraan pembicara",
  tidy: "Rapikan teks",
  minutes: "Notulen",
  translate: "Terjemahan",
  cleanup: "Hapus audio",
};

/* ===================== Transkripsi ===================== */

/** Menunggu sesingkat ini tidak sebanding dengan pindah model. */
const SWITCH_AFTER_SEC = 120;

/**
 * Kuota Whisper dihitung per model, jadi saat model pilihan habis, model satunya dipakai.
 * Large-v3 → turbo hanya bila hasilnya lolos `turboAcceptable`; bila tidak, potongan ini
 * menunggu large-v3. Turbo → large-v3 selalu boleh (lebih akurat).
 */
async function transcribeWithBoth(
  meetingId: string,
  idx: number,
  audio: Buffer,
  opts: { model: string; language: string | null; prompt?: string },
  regions: SpeechRegion[],
  noTurbo: boolean,
) {
  try {
    return await transcribeAudio(audio, opts);
  } catch (e) {
    if (!(e instanceof RateLimited) || e.fullWaitSec <= SWITCH_AFTER_SEC) throw e;
    const where = and(eq(processingSteps.meetingId, meetingId), eq(processingSteps.step, "transcribe"));
    const row = await db.query.processingSteps.findFirst({ where, columns: { state: true } });
    const state: StepState = row?.state ?? { i: 0, n: 0 };
    const toTurbo = opts.model === WHISPER_BEST;
    if (toTurbo && (noTurbo || state.turboRejected?.includes(idx))) throw e;

    let result;
    try {
      result = await transcribeAudio(audio, { ...opts, model: toTurbo ? WHISPER_TURBO : WHISPER_BEST });
    } catch (e2) {
      // Dua-duanya habis → tunggu yang pulih lebih dulu. Gangguan lain → tunggu model pilihan.
      if (e2 instanceof RateLimited && e2.waitSec < e.waitSec) throw e2;
      if (!(e2 instanceof RateLimited)) console.error("[whisper cadangan]", e2);
      throw e;
    }
    if (!toTurbo) return result;
    const ok = turboAcceptable(result.segments, regions);
    const key = ok ? "turboUsed" : "turboRejected";
    await db
      .update(processingSteps)
      .set({ state: { ...state, [key]: [...new Set([...(state[key] ?? []), idx])] } })
      .where(where);
    if (!ok) throw e;
    return result;
  }
}

async function transcribeNext(meeting: Meeting, chunks: { idx: number; rawText: string | null }[]): Promise<StepResult> {
  const total = chunks.length;
  // Klaim potongan berikutnya secara atomik. Potongan diproses berurutan karena
  // teks potongan sebelumnya dipakai sebagai prompt; klaim > 5 menit dianggap basi.
  const { rows } = await db.execute<{
    id: number;
    idx: number;
    blob_url: string | null;
    start_sec: number;
    speech_regions: SpeechRegion[] | null;
    attempts: number;
  }>(sql`
    UPDATE audio_chunk SET status = 'transcribing', claimed_at = now(), attempts = attempts + 1
    WHERE id = (
      SELECT id FROM audio_chunk WHERE meeting_id = ${meeting.id} AND status <> 'done' ORDER BY idx LIMIT 1
    ) AND (status IN ('uploaded', 'error') OR claimed_at IS NULL OR claimed_at < now() - interval '6 minutes')
    RETURNING id, idx, blob_url, start_sec, speech_regions, attempts`);
  const chunk = rows[0];
  if (!chunk) return { state: "busy" };

  // Percobaan sebelumnya mati tanpa sempat mencatat gagal (mis. fungsi kena batas waktu) → hentikan.
  if (chunk.attempts > MAX_ATTEMPTS) {
    const error = `Potongan ${chunk.idx + 1} gagal ditranskrip berulang kali (waktu habis)`;
    await db.update(audioChunks).set({ status: "error", error }).where(eq(audioChunks.id, chunk.id));
    await setStep(meeting.id, "transcribe", "error", error);
    await db.update(meetings).set({ status: "error", error }).where(eq(meetings.id, meeting.id));
    return { state: "error", error };
  }

  await setStep(meeting.id, "transcribe", "running", `Potongan ${chunk.idx + 1}/${total}`);
  try {
    if (!chunk.blob_url) throw new Error("Audio potongan sudah tidak tersedia");
    const terms = (await db.select({ term: glossaryTerms.term }).from(glossaryTerms)).map((g) => g.term);
    // Mode AUTO (rapat campuran bahasa): jangan pancing dengan teks potongan sebelumnya,
    // karena Whisper cenderung ikut bahasa prompt dan malah menerjemahkan.
    const prev = meeting.language ? (chunks.find((c) => c.idx === chunk.idx - 1)?.rawText ?? null) : null;
    // Ada tanda rapat memakai Mandarin/Jepang/Korea → jangan pakai turbo sama sekali.
    const cjkLikely =
      /^(zh|yue|ja|ko)$/.test(meeting.language ?? "") ||
      [meeting.context, meeting.glossary, ...chunks.map((c) => c.rawText)].some(hasCjk);
    const result = await transcribeWithBoth(
      meeting.id,
      chunk.idx,
      await readBlob(chunk.blob_url),
      {
        model: meeting.whisperModel,
        language: meeting.language,
        prompt: buildWhisperPrompt([...splitTerms(meeting.glossary), ...terms], prev),
      },
      chunk.speech_regions ?? [],
      cjkLikely || !!meeting.options.bestWhisperOnly,
    );

    const base = chunk.idx * SEG_STRIDE;
    const spoken = result.segments.filter((s) => s.text.trim());
    const rows = [
      ...spoken.map((s, i) => ({
        meetingId: meeting.id,
        idx: base + i,
        startSec: chunk.start_sec + s.start,
        endSec: chunk.start_sec + s.end,
        text: toTaiwan(s.text.trim()), // Teks asli (raw_text) tetap persis keluaran Whisper
        flag: flagFor(s),
        avgLogprob: s.avg_logprob ?? null,
        noSpeechProb: s.no_speech_prob ?? null,
        compressionRatio: s.compression_ratio ?? null,
      })),
      ...findInaudible(chunk.speech_regions ?? [], spoken.map((s) => [s.start, s.end])).map(([s, e], j) => ({
        meetingId: meeting.id,
        idx: base + SEG_STRIDE / 2 + j,
        startSec: chunk.start_sec + s,
        endSec: chunk.start_sec + e,
        text: "",
        flag: "inaudible" as const,
      })),
    ];

    // Hapus dulu segmen potongan ini (aman bila diulang), lalu simpan hasil baru.
    const clear = db
      .delete(segments)
      .where(and(eq(segments.meetingId, meeting.id), between(segments.idx, base, base + SEG_STRIDE - 1)));
    const mark = db
      .update(audioChunks)
      .set({ status: "done", rawText: result.text, error: null })
      .where(eq(audioChunks.id, chunk.id));
    if (rows.length) await db.batch([clear, db.insert(segments).values(rows), mark]);
    else await db.batch([clear, mark]);
    return { state: "working" };
  } catch (e) {
    if (e instanceof RateLimited) {
      await db
        .update(audioChunks)
        .set({ status: "uploaded", attempts: sql`${audioChunks.attempts} - 1` })
        .where(eq(audioChunks.id, chunk.id));
      await setStep(meeting.id, "transcribe", "running", waitDetail(e.waitSec));
      return { state: "wait", waitSec: e.waitSec };
    }
    const msg = errMsg(e);
    await db.update(audioChunks).set({ status: "error", error: msg }).where(eq(audioChunks.id, chunk.id));
    if (chunk.attempts >= MAX_ATTEMPTS) {
      const error = `Potongan ${chunk.idx + 1} gagal ditranskrip: ${msg}`;
      await setStep(meeting.id, "transcribe", "error", error);
      await db.update(meetings).set({ status: "error", error }).where(eq(meetings.id, meeting.id));
      return { state: "error", error };
    }
    return { state: "working", warning: msg };
  }
}

async function finalizeTranscript(meetingId: string, chunks: { idx: number; rawText: string | null }[], turbo: number) {
  const rawText = chunks.map((c) => c.rawText?.trim()).filter(Boolean).join(" ");
  await db.update(meetings).set({ rawText }).where(eq(meetings.id, meetingId));
  // Audio dihapus segera setelah transkrip selesai.
  await setStep(meetingId, "cleanup", "running");
  try {
    await deleteMeetingAudio(meetingId);
    await setStep(meetingId, "cleanup", "done");
  } catch (e) {
    await setStep(meetingId, "cleanup", "error", errMsg(e));
  }
  await setStep(meetingId, "transcribe", "done", `${chunks.length} potongan${turbo ? ` · ${turbo} turbo` : ""}`);
}

export async function deleteMeetingAudio(meetingId: string) {
  const blobs = await db
    .select({ url: audioChunks.blobUrl })
    .from(audioChunks)
    .where(and(eq(audioChunks.meetingId, meetingId), isNotNull(audioChunks.blobUrl)));
  const urls = blobs.map((b) => b.url!).filter(Boolean);
  if (urls.length) await del(urls);
  await db.update(audioChunks).set({ blobUrl: null }).where(eq(audioChunks.meetingId, meetingId));
}

/* ===================== Langkah LLM ===================== */

/**
 * Konteks panjang diringkas sekali lalu disimpan, agar tidak menghabiskan kuota di tiap bagian.
 * Hanya dibuat sebelum bagian pertama sebuah langkah: pembagian bagian bergantung pada panjang
 * konteks, jadi tidak boleh berubah di tengah langkah.
 */
async function ensureBrief(meeting: Meeting, state: StepState | null) {
  const { context, options } = meeting;
  if ((state?.i ?? 0) > 0 || !context || context.length < BRIEF_MIN_CHARS || options.contextBrief?.source === context) return;
  let text: string | null = null;
  try {
    text = await condenseContext(context);
  } catch (e) {
    if (e instanceof RateLimited) throw e;
    console.error("[ringkas konteks]", e); // gagal → konteks asli tetap dipakai
  }
  // text kosong = "sudah dicoba, pakai konteks asli".
  const contextBrief = { source: context, text: text ?? "" };
  await db
    .update(meetings)
    .set({ options: sql`${meetings.options} || ${JSON.stringify({ contextBrief })}::jsonb` })
    .where(eq(meetings.id, meeting.id));
  meeting.options = { ...options, contextBrief };
}

type Ctx = {
  meeting: Meeting;
  llm: MeetingContext;
  segs: SegLike[];
  names: Record<string, string>;
  roster: Speaker[];
  tidy: string | null;
};
type Outcome = { state: StepState; finished: boolean; detail: string };

async function loadCtx(meeting: Meeting): Promise<Ctx> {
  const [segs, parts, docs, terms] = await Promise.all([
    db
      .select({ id: segments.id, startSec: segments.startSec, text: segments.text, flag: segments.flag, speakerLabel: segments.speakerLabel })
      .from(segments)
      .where(eq(segments.meetingId, meeting.id))
      .orderBy(asc(segments.startSec), asc(segments.idx)),
    db.select().from(participants).where(eq(participants.meetingId, meeting.id)),
    db.select().from(documents).where(and(eq(documents.meetingId, meeting.id), eq(documents.kind, "tidy"))),
    db.select({ term: glossaryTerms.term }).from(glossaryTerms),
  ]);
  const names: Record<string, string> = {};
  for (const p of parts) if (p.speakerLabel && p.name) names[p.speakerLabel] = p.name;
  return {
    meeting,
    llm: {
      context: meeting.context,
      brief: (meeting.options.contextBrief?.source === meeting.context && meeting.options.contextBrief?.text) || null,
      glossary: meeting.glossary, glossaryGlobal: terms.map((t) => t.term),
    },
    segs,
    names,
    roster: parts.map((p) => ({ label: p.speakerLabel ?? "", name: p.name, role: p.role, notes: null })),
    tidy: docs[0]?.content ?? null,
  };
}

const part = (i: number, n: number) => ({ i, n });
/** Tandai bila ada bagian yang dikerjakan model cadangan. */
const withBackup = (s: StepState | null, model: string) => !!s?.backup || isBackupModel(model);
const backupTag = (b: boolean) => (b ? " · model cadangan" : "");
const label = (i: number, n: number) => (n > 1 ? `Bagian ${Math.min(i + 1, n)}/${n}` : "");

const HANDLERS: Record<LlmStep, (c: Ctx, s: StepState | null) => Promise<Outcome>> = {
  async speakers(c, s) {
    const batches = batchLines(
      c.segs.filter((x) => x.flag !== "inaudible").map((x) => `${x.id}|${x.text}`),
      batchBudget("speakers", c.llm),
    );
    const n = batches.length;
    const i = s?.i ?? 0;
    if (!n) return { state: { i: 0, n: 0 }, finished: true, detail: "Tidak ada ucapan" };

    const res = await labelSpeakers(c.llm, batches[i], s?.roster ?? [], part(i, n));
    const ids = new Set(batches[i].map((l) => Number(l.split("|")[0])));
    const valid = res.lines.filter((l) => ids.has(l.id) && /^P\d{1,2}$/.test(l.speaker));
    if (valid.length) {
      const values = sql.join(valid.map((l) => sql`(${l.id}::int, ${l.speaker}::text)`), sql`, `);
      await db.execute(sql`
        UPDATE segment SET speaker_label = v.s FROM (VALUES ${values}) AS v(id, s)
        WHERE segment.id = v.id AND segment.meeting_id = ${c.meeting.id}`);
    }
    const roster = res.roster.filter((r) => /^P\d{1,2}$/.test(r.label));
    const backup = withBackup(s, res.model);
    const finished = i + 1 >= n;
    if (finished) {
      await db.delete(participants).where(eq(participants.meetingId, c.meeting.id));
      if (roster.length) {
        await db.insert(participants).values(
          roster.map((r) => ({ meetingId: c.meeting.id, speakerLabel: r.label, name: r.name, role: r.role })),
        );
      }
    }
    return {
      state: { i: i + 1, n, roster, backup },
      finished,
      detail: finished ? `${roster.length} pembicara${backupTag(backup)}` : label(i + 1, n),
    };
  },

  async tidy(c, s) {
    const batches = batchLines(transcriptLines(c.segs, c.names), batchBudget("tidy", c.llm));
    const n = batches.length;
    const i = s?.i ?? 0;
    const parts = [...(s?.parts ?? [])];
    let backup = !!s?.backup;
    if (n) {
      const r = await tidyText(c.llm, batches[i], part(i, n));
      parts[i] = r.value;
      backup = withBackup(s, r.model);
    }
    const finished = i + 1 >= n;
    if (finished) await saveDocument(c.meeting.id, "tidy", null, parts.join("\n\n"));
    return { state: { i: i + 1, n, parts, backup }, finished, detail: finished ? `Selesai${backupTag(backup)}` : label(i + 1, n) };
  },

  async minutes(c, s) {
    const lang = c.meeting.options.minutesLang || "Indonesia";
    const source = c.tidy ? paragraphs(c.tidy) : transcriptLines(c.segs, c.names);
    const batches = batchLines(source, batchBudget("minutes", c.llm));
    const n = batches.length;
    const i = s?.i ?? 0;
    const parts = [...(s?.parts ?? [])];
    if (!n) return { state: { i: 0, n: 0 }, finished: true, detail: "Tidak ada isi" };

    // Rapat panjang: catatan per bagian dulu (map), lalu satu notulen akhir (reduce).
    if (n > 1 && i < n) {
      const r = await minutesNotes(c.llm, lang, batches[i], part(i, n));
      parts[i] = r.value;
      return { state: { i: i + 1, n, parts, backup: withBackup(s, r.model) }, finished: false, detail: i + 1 < n ? label(i + 1, n) : "Menyusun notulen" };
    }
    const material = n > 1 ? parts.map((p, k) => `--- Bagian ${k + 1} ---\n${p}`).join("\n\n") : (batches[0] ?? []).join("\n");
    const { value: m, model } = await finalMinutes(c.llm, lang, material, c.roster, n > 1);
    await saveMinutes(c, m, model);
    const backup = withBackup(s, model);
    return { state: { i: n + 1, n, parts, backup }, finished: true, detail: `${m.action_items.length} action item${backupTag(backup)}` };
  },

  async translate(c, s) {
    const lang = c.meeting.options.translateTo;
    if (!lang) return { state: { i: 0, n: 0 }, finished: true, detail: "Tidak dipilih" };
    const source = c.tidy ? paragraphs(c.tidy) : transcriptLines(c.segs, c.names);
    const batches = batchLines(source, batchBudget("translate", c.llm));
    const n = batches.length;
    const i = s?.i ?? 0;
    const parts = [...(s?.parts ?? [])];
    let backup = !!s?.backup;
    if (n) {
      const r = await translateText(c.llm, lang, batches[i], !c.tidy);
      parts[i] = r.value;
      backup = withBackup(s, r.model);
    }
    const finished = i + 1 >= n;
    if (finished) await saveDocument(c.meeting.id, "translation", lang, parts.join("\n\n"));
    return { state: { i: i + 1, n, parts, backup }, finished, detail: finished ? `${lang}${backupTag(backup)}` : label(i + 1, n) };
  },
};

async function saveDocument(meetingId: string, kind: "tidy" | "translation", lang: string | null, content: string) {
  // Hanya teks rapi (bahasa asli) atau terjemahan ke Mandarin; kanji Jepang dll. jangan diubah.
  if (kind === "tidy" || /中文|mandarin/i.test(lang ?? "")) content = toTaiwan(content);
  await db
    .insert(documents)
    .values({ meetingId, kind, lang, content })
    .onConflictDoUpdate({ target: [documents.meetingId, documents.kind], set: { lang, content, createdAt: new Date() } });
}

const clean = (v: string) => (v && v.trim() !== "-" ? v.trim() : null);

async function saveMinutes(c: Ctx, m: Minutes, model: string) {
  const id = c.meeting.id;
  await db.batch([
    db.delete(minutes).where(eq(minutes.meetingId, id)),
    db.delete(topics).where(eq(topics.meetingId, id)),
    db.delete(decisions).where(eq(decisions.meetingId, id)),
    db.delete(actionItems).where(eq(actionItems.meetingId, id)),
    db.insert(minutes).values({ meetingId: id, summary: m.ringkasan, raw: m, model }),
  ]);
  if (m.topik.length) {
    await db.insert(topics).values(m.topik.map((t, ord) => ({ meetingId: id, ord, title: t.judul, points: t.poin })));
  }
  if (m.keputusan.length) {
    await db.insert(decisions).values(
      m.keputusan.map((d, ord) => ({ meetingId: id, ord, text: d.teks, needsConfirmation: d.perlu_konfirmasi })),
    );
  }
  if (m.action_items.length) {
    await db.insert(actionItems).values(
      m.action_items.map((a, ord) => ({
        meetingId: id,
        ord,
        task: a.tugas,
        pic: clean(a.pic),
        due: clean(a.tenggat),
        needsConfirmation: a.perlu_konfirmasi,
      })),
    );
  }

  // Lengkapi peserta: nama/peran dari notulen mengisi yang masih kosong.
  const existing = await db.select().from(participants).where(eq(participants.meetingId, id));
  for (const p of m.peserta) {
    const name = clean(p.nama);
    const role = clean(p.peran);
    const match = existing.find((e) => (p.label && e.speakerLabel === p.label) || (name && e.name === name));
    if (match) {
      await db
        .update(participants)
        .set({ name: match.name ?? name, role: match.role ?? role })
        .where(eq(participants.id, match.id));
    } else if (name || role) {
      await db.insert(participants).values({ meetingId: id, speakerLabel: clean(p.label), name, role });
    }
  }

  if (c.meeting.options.autoTitle && m.judul.trim()) {
    await db.update(meetings).set({ title: m.judul.trim().slice(0, 200) }).where(eq(meetings.id, id));
  }
}

async function runLlm(meeting: Meeting): Promise<StepResult | null> {
  const steps = await db
    .select()
    .from(processingSteps)
    .where(and(eq(processingSteps.meetingId, meeting.id), inArray(processingSteps.step, [...LLM_STEPS])));
  const next = LLM_STEPS.map((k) => steps.find((s) => s.step === k)).find(
    (s) => s && (s.status === "pending" || s.status === "running"),
  );
  if (!next) return null;
  const step = next.step as LlmStep;

  // Klaim atomik: hanya satu tab yang mengerjakan bagian ini. Klaim dianggap basi setelah
  // 6 menit (> batas durasi fungsi 5 menit). Bila klaim lama belum dilepas, percobaan
  // sebelumnya mati di tengah jalan (mis. waktu habis) → hitung sebagai satu kegagalan.
  const { rows } = await db.execute<{ state: StepState | null; token: string }>(sql`
    UPDATE processing_step
    SET claimed_at = now(), status = 'running', started_at = coalesce(started_at, now()),
        state = CASE WHEN claimed_at IS NOT NULL
          THEN jsonb_set(coalesce(state, '{"i":0,"n":0}'::jsonb), '{attempts}', to_jsonb(coalesce((state->>'attempts')::int, 0) + 1))
          ELSE state END
    WHERE meeting_id = ${meeting.id} AND step = ${step} AND status IN ('pending', 'running')
      AND (claimed_at IS NULL OR claimed_at < now() - interval '6 minutes')
    RETURNING state, claimed_at::text AS token`);
  if (!rows.length) return { state: "busy" };
  const prev = rows[0].state;
  // Semua tulisan berikutnya hanya berlaku bila klaim ini masih milik kita (tab lain bisa
  // mengambil alih klaim basi; jangan timpa progresnya dengan state lama).
  const where = and(
    eq(processingSteps.meetingId, meeting.id),
    eq(processingSteps.step, step),
    sql`${processingSteps.claimedAt}::text = ${rows[0].token}`,
  );

  if (!process.env.GROQ_API_KEY) {
    await db.update(processingSteps).set({ status: "error", detail: "GROQ_API_KEY belum diisi", claimedAt: null }).where(where);
    return { state: "working" };
  }
  if ((prev?.attempts ?? 0) >= MAX_ATTEMPTS) {
    await db
      .update(processingSteps)
      .set({ status: "error", detail: "Gagal berulang kali (waktu habis)", claimedAt: null, finishedAt: new Date() })
      .where(where);
    return { state: "working" };
  }

  try {
    await ensureBrief(meeting, prev);
    const out = await HANDLERS[step](await loadCtx(meeting), prev);
    await db
      .update(processingSteps)
      .set({
        state: out.state,
        detail: out.detail,
        claimedAt: null,
        status: out.finished ? "done" : "running",
        ...(out.finished && { finishedAt: new Date() }),
      })
      .where(where);
    return { state: "working" };
  } catch (e) {
    if (e instanceof RateLimited) {
      await db.update(processingSteps).set({ claimedAt: null, detail: waitDetail(e.waitSec) }).where(where);
      return { state: "wait", waitSec: e.waitSec };
    }
    // Gagal: coba lagi s.d. 3×, lalu tandai error dan lanjut ke langkah berikutnya.
    const attempts = (prev?.attempts ?? 0) + 1;
    const msg = errMsg(e);
    console.error(`[${step}]`, e);
    await db
      .update(processingSteps)
      .set({
        claimedAt: null,
        state: { ...(prev ?? { i: 0, n: 0 }), attempts },
        ...(attempts >= MAX_ATTEMPTS ? { status: "error" as const, detail: msg, finishedAt: new Date() } : { detail: `Diulang: ${msg}` }),
      })
      .where(where);
    return { state: "working", warning: msg };
  }
}
