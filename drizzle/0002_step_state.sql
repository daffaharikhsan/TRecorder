ALTER TABLE "processing_step" ADD COLUMN "state" jsonb;--> statement-breakpoint
ALTER TABLE "processing_step" ADD COLUMN "claimed_at" timestamp with time zone;