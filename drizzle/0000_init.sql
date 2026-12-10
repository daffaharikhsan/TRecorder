CREATE TYPE "public"."chunk_status" AS ENUM('uploaded', 'transcribing', 'done', 'error');--> statement-breakpoint
CREATE TYPE "public"."document_kind" AS ENUM('tidy', 'translation');--> statement-breakpoint
CREATE TYPE "public"."meeting_status" AS ENUM('uploading', 'processing', 'done', 'error');--> statement-breakpoint
CREATE TYPE "public"."segment_flag" AS ENUM('ok', 'unclear', 'inaudible');--> statement-breakpoint
CREATE TYPE "public"."step_key" AS ENUM('convert', 'transcribe', 'speakers', 'tidy', 'minutes', 'translate', 'cleanup');--> statement-breakpoint
CREATE TYPE "public"."step_status" AS ENUM('pending', 'running', 'done', 'error', 'skipped');--> statement-breakpoint
CREATE TABLE "action_item" (
	"id" serial PRIMARY KEY NOT NULL,
	"meeting_id" uuid NOT NULL,
	"ord" integer NOT NULL,
	"task" text NOT NULL,
	"pic" text,
	"due" text,
	"done" boolean DEFAULT false NOT NULL,
	"needs_confirmation" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "audio_chunk" (
	"id" serial PRIMARY KEY NOT NULL,
	"meeting_id" uuid NOT NULL,
	"idx" integer NOT NULL,
	"blob_url" text,
	"start_sec" real NOT NULL,
	"duration_sec" real NOT NULL,
	"speech_regions" jsonb,
	"raw_text" text,
	"status" "chunk_status" DEFAULT 'uploaded' NOT NULL,
	"error" text
);
--> statement-breakpoint
CREATE TABLE "decision" (
	"id" serial PRIMARY KEY NOT NULL,
	"meeting_id" uuid NOT NULL,
	"ord" integer NOT NULL,
	"text" text NOT NULL,
	"needs_confirmation" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "document" (
	"id" serial PRIMARY KEY NOT NULL,
	"meeting_id" uuid NOT NULL,
	"kind" "document_kind" NOT NULL,
	"lang" text,
	"content" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "glossary_term" (
	"id" serial PRIMARY KEY NOT NULL,
	"term" text NOT NULL,
	"note" text,
	CONSTRAINT "glossary_term_term_unique" UNIQUE("term")
);
--> statement-breakpoint
CREATE TABLE "meeting" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"title" text NOT NULL,
	"recorded_at" timestamp with time zone,
	"duration_sec" real,
	"language" text,
	"whisper_model" text DEFAULT 'whisper-large-v3' NOT NULL,
	"llm_model" text DEFAULT 'openai/gpt-oss-120b' NOT NULL,
	"context" text,
	"glossary" text,
	"options" jsonb NOT NULL,
	"source" text DEFAULT 'upload' NOT NULL,
	"source_name" text,
	"raw_text" text,
	"status" "meeting_status" DEFAULT 'uploading' NOT NULL,
	"error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "minutes" (
	"meeting_id" uuid PRIMARY KEY NOT NULL,
	"summary" text NOT NULL,
	"raw" jsonb NOT NULL,
	"model" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "participant" (
	"id" serial PRIMARY KEY NOT NULL,
	"meeting_id" uuid NOT NULL,
	"speaker_label" text,
	"name" text,
	"role" text,
	"person_id" integer
);
--> statement-breakpoint
CREATE TABLE "person" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"role" text,
	CONSTRAINT "person_name_unique" UNIQUE("name")
);
--> statement-breakpoint
CREATE TABLE "processing_step" (
	"meeting_id" uuid NOT NULL,
	"step" "step_key" NOT NULL,
	"status" "step_status" DEFAULT 'pending' NOT NULL,
	"detail" text,
	"started_at" timestamp with time zone,
	"finished_at" timestamp with time zone,
	CONSTRAINT "processing_step_meeting_id_step_pk" PRIMARY KEY("meeting_id","step")
);
--> statement-breakpoint
CREATE TABLE "segment" (
	"id" serial PRIMARY KEY NOT NULL,
	"meeting_id" uuid NOT NULL,
	"idx" integer NOT NULL,
	"start_sec" real NOT NULL,
	"end_sec" real NOT NULL,
	"text" text NOT NULL,
	"flag" "segment_flag" DEFAULT 'ok' NOT NULL,
	"avg_logprob" real,
	"no_speech_prob" real,
	"compression_ratio" real,
	"speaker_label" text
);
--> statement-breakpoint
CREATE TABLE "topic" (
	"id" serial PRIMARY KEY NOT NULL,
	"meeting_id" uuid NOT NULL,
	"ord" integer NOT NULL,
	"title" text NOT NULL,
	"points" jsonb NOT NULL
);
--> statement-breakpoint
ALTER TABLE "action_item" ADD CONSTRAINT "action_item_meeting_id_meeting_id_fk" FOREIGN KEY ("meeting_id") REFERENCES "public"."meeting"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audio_chunk" ADD CONSTRAINT "audio_chunk_meeting_id_meeting_id_fk" FOREIGN KEY ("meeting_id") REFERENCES "public"."meeting"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "decision" ADD CONSTRAINT "decision_meeting_id_meeting_id_fk" FOREIGN KEY ("meeting_id") REFERENCES "public"."meeting"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "document" ADD CONSTRAINT "document_meeting_id_meeting_id_fk" FOREIGN KEY ("meeting_id") REFERENCES "public"."meeting"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "minutes" ADD CONSTRAINT "minutes_meeting_id_meeting_id_fk" FOREIGN KEY ("meeting_id") REFERENCES "public"."meeting"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "participant" ADD CONSTRAINT "participant_meeting_id_meeting_id_fk" FOREIGN KEY ("meeting_id") REFERENCES "public"."meeting"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "participant" ADD CONSTRAINT "participant_person_id_person_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."person"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "processing_step" ADD CONSTRAINT "processing_step_meeting_id_meeting_id_fk" FOREIGN KEY ("meeting_id") REFERENCES "public"."meeting"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "segment" ADD CONSTRAINT "segment_meeting_id_meeting_id_fk" FOREIGN KEY ("meeting_id") REFERENCES "public"."meeting"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "topic" ADD CONSTRAINT "topic_meeting_id_meeting_id_fk" FOREIGN KEY ("meeting_id") REFERENCES "public"."meeting"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "action_item_done_idx" ON "action_item" USING btree ("done");--> statement-breakpoint
CREATE UNIQUE INDEX "audio_chunk_meeting_idx" ON "audio_chunk" USING btree ("meeting_id","idx");--> statement-breakpoint
CREATE UNIQUE INDEX "document_meeting_kind_idx" ON "document" USING btree ("meeting_id","kind");--> statement-breakpoint
CREATE INDEX "meeting_created_idx" ON "meeting" USING btree ("created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "segment_meeting_idx" ON "segment" USING btree ("meeting_id","idx");