CREATE TYPE "public"."schedule_entry_change_action" AS ENUM('created', 'copied', 'updated', 'moved', 'hidden', 'shown', 'withdrawn', 'restored', 'owners');--> statement-breakpoint
CREATE TABLE "schedule_entry_changes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"entry_id" uuid NOT NULL,
	"actor_subject" text NOT NULL,
	"action" "schedule_entry_change_action" NOT NULL,
	"changes" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "schedule_entries" ADD COLUMN "updated_by" text;--> statement-breakpoint
ALTER TABLE "schedule_entry_changes" ADD CONSTRAINT "schedule_entry_changes_entry_id_schedule_entries_id_fk" FOREIGN KEY ("entry_id") REFERENCES "public"."schedule_entries"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "schedule_entry_changes_entry_idx" ON "schedule_entry_changes" USING btree ("entry_id","created_at");