import { relations } from "drizzle-orm";
import {
  boolean,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  real,
  serial,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

const createdAt = () => timestamp("created_at", { withTimezone: true }).defaultNow().notNull();

/* ============ Enum ============ */

export const meetingStatus = pgEnum("meeting_status", [
  "uploading", // potongan audio sedang diunggah
  "processing", // transkrip / LLM berjalan
  "done",
  "error",
]);

export const chunkStatus = pgEnum("chunk_status", ["uploaded", "transcribing", "done", "error"]);

export const stepKey = pgEnum("step_key", [
  "convert", // konversi & pemotongan di browser
  "transcribe", // Whisper per potongan
  "speakers", // perkiraan pembicara dari isi teks
  "tidy", // merapikan teks
  "minutes", // notulen
  "translate",
  "cleanup", // hapus audio dari Blob
]);

export const stepStatus = pgEnum("step_status", ["pending", "running", "done", "error", "skipped"]);

/** ok = normal, unclear = keyakinan Whisper rendah, inaudible = ada suara tapi tidak ada teks */
export const segmentFlag = pgEnum("segment_flag", ["ok", "unclear", "inaudible"]);

export const documentKind = pgEnum("document_kind", ["tidy", "translation"]);

/* ============ Tabel ============ */

export type MeetingOptions = {
  tidy: boolean;
  minutes: boolean;
  minutesLang: string; // "Indonesia" | "English"
  speakers: boolean; // label pembicara per paragraf (perkiraan)
  translateTo: string | null;
  /** Judul dibuat otomatis — boleh diganti judul dari notulen. */
  autoTitle: boolean;
  /** "Lebih akurat": jangan pernah memakai Whisper turbo, walau harus menunggu kuota lebih lama. */
  bestWhisperOnly?: boolean;
  /** Ringkasan konteks panjang untuk disertakan di tiap bagian; berlaku selama `source` = konteks saat ini. */
  contextBrief?: { source: string; text: string };
};

export const meetings = pgTable(
  "meeting",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    title: text("title").notNull(),
    recordedAt: timestamp("recorded_at", { withTimezone: true }),
    durationSec: real("duration_sec"),
    language: text("language"), // kode ISO (mis. "id"), null = deteksi otomatis
    whisperModel: text("whisper_model").notNull().default("whisper-large-v3"),
    llmModel: text("llm_model").notNull().default("openai/gpt-oss-120b"),
    context: text("context"), // agenda / peserta dari user
    glossary: text("glossary"), // istilah khusus rapat ini
    options: jsonb("options").$type<MeetingOptions>().notNull(),
    source: text("source").notNull().default("upload"), // "upload" | "record"
    sourceName: text("source_name"),
    /** Output Whisper apa adanya, tanpa penanda atau perapian. */
    rawText: text("raw_text"),
    status: meetingStatus("status").notNull().default("uploading"),
    error: text("error"),
    createdAt: createdAt(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (t) => [index("meeting_created_idx").on(t.createdAt)],
);

export type SpeechRegion = [start: number, end: number];

export type Speaker = { label: string; name: string | null; role: string | null; notes: string | null };

export type StepState = {
  i: number; // bagian berikutnya yang dikerjakan
  n: number; // jumlah bagian
  parts?: string[]; // hasil teks per bagian (rapikan/terjemah/catatan notulen)
  roster?: Speaker[]; // daftar pembicara (perkiraan)
  backup?: boolean; // ada bagian yang dibuat model cadangan (kuota harian model utama habis)
  attempts?: number; // percobaan gagal berturut-turut
  turboUsed?: number[]; // transkripsi: potongan yang memakai Whisper turbo
  turboRejected?: number[]; // transkripsi: potongan yang hasil turbonya ditolak → wajib large-v3
};

export const audioChunks = pgTable(
  "audio_chunk",
  {
    id: serial("id").primaryKey(),
    meetingId: uuid("meeting_id")
      .notNull()
      .references(() => meetings.id, { onDelete: "cascade" }),
    idx: integer("idx").notNull(),
    blobUrl: text("blob_url"), // null setelah audio dihapus
    startSec: real("start_sec").notNull(),
    durationSec: real("duration_sec").notNull(),
    /** Bagian yang ada suaranya (detik, relatif terhadap potongan) — untuk deteksi [tidak terdengar]. */
    speechRegions: jsonb("speech_regions").$type<SpeechRegion[]>(),
    rawText: text("raw_text"),
    status: chunkStatus("status").notNull().default("uploaded"),
    /** Kapan potongan diambil untuk ditranskrip — klaim yang basi boleh diambil ulang. */
    claimedAt: timestamp("claimed_at", { withTimezone: true }),
    attempts: integer("attempts").notNull().default(0),
    error: text("error"),
  },
  (t) => [uniqueIndex("audio_chunk_meeting_idx").on(t.meetingId, t.idx)],
);

export const segments = pgTable(
  "segment",
  {
    id: serial("id").primaryKey(),
    meetingId: uuid("meeting_id")
      .notNull()
      .references(() => meetings.id, { onDelete: "cascade" }),
    idx: integer("idx").notNull(),
    startSec: real("start_sec").notNull(),
    endSec: real("end_sec").notNull(),
    text: text("text").notNull(),
    flag: segmentFlag("flag").notNull().default("ok"),
    avgLogprob: real("avg_logprob"),
    noSpeechProb: real("no_speech_prob"),
    compressionRatio: real("compression_ratio"),
    speakerLabel: text("speaker_label"), // "Pembicara 1" (perkiraan)
  },
  (t) => [uniqueIndex("segment_meeting_idx").on(t.meetingId, t.idx)],
);

export const processingSteps = pgTable(
  "processing_step",
  {
    meetingId: uuid("meeting_id")
      .notNull()
      .references(() => meetings.id, { onDelete: "cascade" }),
    step: stepKey("step").notNull(),
    status: stepStatus("status").notNull().default("pending"),
    detail: text("detail"),
    /** Progres langkah bertahap (LLM): indeks bagian, hasil sementara, dll. */
    state: jsonb("state").$type<StepState>(),
    /** Penanda sedang dikerjakan — mencegah dua tab mengerjakan bagian yang sama. */
    claimedAt: timestamp("claimed_at", { withTimezone: true }),
    startedAt: timestamp("started_at", { withTimezone: true }),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
  },
  (t) => [primaryKey({ columns: [t.meetingId, t.step] })],
);

export const minutes = pgTable("minutes", {
  meetingId: uuid("meeting_id")
    .primaryKey()
    .references(() => meetings.id, { onDelete: "cascade" }),
  summary: text("summary").notNull(),
  raw: jsonb("raw").notNull(), // output LLM utuh
  model: text("model").notNull(),
  createdAt: createdAt(),
});

export const topics = pgTable("topic", {
  id: serial("id").primaryKey(),
  meetingId: uuid("meeting_id")
    .notNull()
    .references(() => meetings.id, { onDelete: "cascade" }),
  ord: integer("ord").notNull(),
  title: text("title").notNull(),
  points: jsonb("points").$type<string[]>().notNull(),
});

export const decisions = pgTable("decision", {
  id: serial("id").primaryKey(),
  meetingId: uuid("meeting_id")
    .notNull()
    .references(() => meetings.id, { onDelete: "cascade" }),
  ord: integer("ord").notNull(),
  text: text("text").notNull(),
  needsConfirmation: boolean("needs_confirmation").notNull().default(false),
});

export const actionItems = pgTable(
  "action_item",
  {
    id: serial("id").primaryKey(),
    meetingId: uuid("meeting_id")
      .notNull()
      .references(() => meetings.id, { onDelete: "cascade" }),
    ord: integer("ord").notNull(),
    task: text("task").notNull(),
    pic: text("pic"),
    due: text("due"), // teks bebas ("Jumat depan") — tidak selalu tanggal pasti
    done: boolean("done").notNull().default(false),
    needsConfirmation: boolean("needs_confirmation").notNull().default(false),
  },
  (t) => [index("action_item_done_idx").on(t.done)],
);

export const documents = pgTable(
  "document",
  {
    id: serial("id").primaryKey(),
    meetingId: uuid("meeting_id")
      .notNull()
      .references(() => meetings.id, { onDelete: "cascade" }),
    kind: documentKind("kind").notNull(),
    lang: text("lang"),
    content: text("content").notNull(),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("document_meeting_kind_idx").on(t.meetingId, t.kind)],
);

/** Orang yang pernah ikut rapat — dipakai ulang lintas rapat. */
export const people = pgTable("person", {
  id: serial("id").primaryKey(),
  name: text("name").notNull().unique(),
  role: text("role"),
});

/** Peserta & peran yang terdeteksi di satu rapat (bisa dikoreksi user). */
export const participants = pgTable("participant", {
  id: serial("id").primaryKey(),
  meetingId: uuid("meeting_id")
    .notNull()
    .references(() => meetings.id, { onDelete: "cascade" }),
  speakerLabel: text("speaker_label"), // "Pembicara 1"
  name: text("name"),
  role: text("role"),
  personId: integer("person_id").references(() => people.id, { onDelete: "set null" }),
});

/** Istilah global, otomatis ikut ke prompt Whisper & LLM di semua rapat. */
export const glossaryTerms = pgTable("glossary_term", {
  id: serial("id").primaryKey(),
  term: text("term").notNull().unique(),
  note: text("note"),
});

/* ============ Relasi ============ */

export const meetingRelations = relations(meetings, ({ many, one }) => ({
  chunks: many(audioChunks),
  segments: many(segments),
  steps: many(processingSteps),
  minutes: one(minutes),
  topics: many(topics),
  decisions: many(decisions),
  actionItems: many(actionItems),
  documents: many(documents),
  participants: many(participants),
}));

const toMeeting = (table: typeof audioChunks | typeof segments | typeof processingSteps | typeof topics | typeof decisions | typeof actionItems | typeof documents) =>
  relations(table, ({ one }) => ({
    meeting: one(meetings, { fields: [table.meetingId], references: [meetings.id] }),
  }));

export const audioChunkRelations = toMeeting(audioChunks);
export const segmentRelations = toMeeting(segments);
export const processingStepRelations = toMeeting(processingSteps);
export const topicRelations = toMeeting(topics);
export const decisionRelations = toMeeting(decisions);
export const actionItemRelations = toMeeting(actionItems);
export const documentRelations = toMeeting(documents);

export const minutesRelations = relations(minutes, ({ one }) => ({
  meeting: one(meetings, { fields: [minutes.meetingId], references: [meetings.id] }),
}));

export const participantRelations = relations(participants, ({ one }) => ({
  meeting: one(meetings, { fields: [participants.meetingId], references: [meetings.id] }),
  person: one(people, { fields: [participants.personId], references: [people.id] }),
}));
