CREATE TYPE "public"."schedule_audience" AS ENUM('students', 'teachers', 'parents', 'chaperones', 'jury', 'staff');--> statement-breakpoint
CREATE TABLE "schedule_entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"schedule_id" uuid NOT NULL,
	"date" date NOT NULL,
	"start_time" time,
	"end_time" time,
	"title" text NOT NULL,
	"location_id" uuid,
	"audiences" "schedule_audience"[] DEFAULT '{}'::schedule_audience[] NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"notes" text DEFAULT '' NOT NULL,
	"links" text[] DEFAULT '{}'::text[] NOT NULL,
	"hidden" boolean DEFAULT false NOT NULL,
	"shown_at" timestamp with time zone,
	"changed_at" timestamp with time zone,
	"withdrawn_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "schedule_entries_title_len" CHECK (char_length("schedule_entries"."title") between 1 and 300),
	CONSTRAINT "schedule_entries_description_len" CHECK (char_length("schedule_entries"."description") <= 4000),
	CONSTRAINT "schedule_entries_notes_len" CHECK (char_length("schedule_entries"."notes") <= 4000),
	CONSTRAINT "schedule_entries_links_max" CHECK (cardinality("schedule_entries"."links") <= 20),
	CONSTRAINT "schedule_entries_time_order" CHECK ("schedule_entries"."end_time" is null or ("schedule_entries"."start_time" is not null and "schedule_entries"."end_time" > "schedule_entries"."start_time"))
);
--> statement-breakpoint
CREATE TABLE "schedule_entry_owners" (
	"entry_id" uuid NOT NULL,
	"owner_subject" text NOT NULL,
	"task" text DEFAULT '' NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "schedule_entry_owners_entry_id_owner_subject_pk" PRIMARY KEY("entry_id","owner_subject"),
	CONSTRAINT "schedule_entry_owners_task_len" CHECK (char_length("schedule_entry_owners"."task") <= 500)
);
--> statement-breakpoint
CREATE TABLE "schedule_locations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"schedule_id" uuid NOT NULL,
	"name" text NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "schedule_locations_name_len" CHECK (char_length("schedule_locations"."name") between 1 and 100)
);
--> statement-breakpoint
CREATE TABLE "schedules" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"visible" boolean DEFAULT false NOT NULL,
	"timeline_locked" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "schedules_event_id_unique" UNIQUE("event_id")
);
--> statement-breakpoint
ALTER TABLE "schedule_entries" ADD CONSTRAINT "schedule_entries_schedule_id_schedules_id_fk" FOREIGN KEY ("schedule_id") REFERENCES "public"."schedules"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "schedule_entries" ADD CONSTRAINT "schedule_entries_location_id_schedule_locations_id_fk" FOREIGN KEY ("location_id") REFERENCES "public"."schedule_locations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "schedule_entry_owners" ADD CONSTRAINT "schedule_entry_owners_entry_id_schedule_entries_id_fk" FOREIGN KEY ("entry_id") REFERENCES "public"."schedule_entries"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "schedule_locations" ADD CONSTRAINT "schedule_locations_schedule_id_schedules_id_fk" FOREIGN KEY ("schedule_id") REFERENCES "public"."schedules"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "schedules" ADD CONSTRAINT "schedules_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "schedule_entries_schedule_date_idx" ON "schedule_entries" USING btree ("schedule_id","date");--> statement-breakpoint
CREATE INDEX "schedule_entries_location_idx" ON "schedule_entries" USING btree ("location_id");--> statement-breakpoint
CREATE UNIQUE INDEX "schedule_locations_name_unique" ON "schedule_locations" USING btree ("schedule_id","name");