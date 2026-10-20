ALTER TABLE "events" DROP CONSTRAINT IF EXISTS "events_current_scoring_phase_id_phases_id_fk";--> statement-breakpoint
ALTER TABLE "jury_assignments" DROP CONSTRAINT IF EXISTS "jury_assignments_phase_id_phases_id_fk";--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN IF NOT EXISTS "current_scoring_phase_id" uuid;--> statement-breakpoint
ALTER TABLE "phases" ADD COLUMN IF NOT EXISTS "top_n_only" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "registrations" ADD COLUMN IF NOT EXISTS "turned_in_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_current_scoring_phase_id_phases_id_fk" FOREIGN KEY ("current_scoring_phase_id") REFERENCES "public"."phases"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "jury_assignments" ADD CONSTRAINT "jury_assignments_phase_id_phases_id_fk" FOREIGN KEY ("phase_id") REFERENCES "public"."phases"("id") ON DELETE cascade ON UPDATE no action;
