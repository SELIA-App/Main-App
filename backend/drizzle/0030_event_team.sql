CREATE TABLE "event_team_members" (
	"event_id" uuid NOT NULL,
	"member_subject" text NOT NULL,
	"added_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "event_team_members_event_id_member_subject_pk" PRIMARY KEY("event_id","member_subject")
);
--> statement-breakpoint
ALTER TABLE "event_team_members" ADD CONSTRAINT "event_team_members_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;