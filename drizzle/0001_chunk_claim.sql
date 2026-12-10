ALTER TABLE "audio_chunk" ADD COLUMN "claimed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "audio_chunk" ADD COLUMN "attempts" integer DEFAULT 0 NOT NULL;