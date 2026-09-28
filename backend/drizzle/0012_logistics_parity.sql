CREATE TYPE "public"."call_status" AS ENUM('not_called', 'call_again', 'called');--> statement-breakpoint
ALTER TYPE "public"."participation_role" ADD VALUE 'driver';--> statement-breakpoint
CREATE TABLE "audit_log" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"seq" bigserial NOT NULL,
	"event_id" uuid,
	"registration_id" uuid,
	"actor_subject" text NOT NULL,
	"actor_kind" text NOT NULL,
	"method" text NOT NULL,
	"route" text NOT NULL,
	"params" jsonb NOT NULL,
	"body" jsonb,
	"status" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "audit_log_seq_unique" UNIQUE("seq")
);
--> statement-breakpoint
ALTER TABLE "participant_logistics" ADD COLUMN "call_status" "call_status" DEFAULT 'not_called' NOT NULL;--> statement-breakpoint
ALTER TABLE "participant_logistics" ADD COLUMN "note" text;--> statement-breakpoint
CREATE INDEX "audit_log_event_seq_idx" ON "audit_log" USING btree ("event_id","seq");--> statement-breakpoint
CREATE INDEX "audit_log_registration_seq_idx" ON "audit_log" USING btree ("registration_id","seq");