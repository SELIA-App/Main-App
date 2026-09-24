CREATE TYPE "public"."cancellation_source" AS ENUM('participant', 'admin');--> statement-breakpoint
ALTER TABLE "registrations" ADD COLUMN "cancellation_source" "cancellation_source";--> statement-breakpoint
ALTER TABLE "registrations" ADD COLUMN "cancellation_reason" text;--> statement-breakpoint
ALTER TABLE "registrations" ADD COLUMN "cancelled_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "registrations" ADD COLUMN "cancelled_by_subject" text;--> statement-breakpoint
UPDATE "registrations" SET "cancellation_source" = 'admin' WHERE "status" = 'cancelled';--> statement-breakpoint
DROP INDEX "registrations_event_subject_unique";--> statement-breakpoint
DROP INDEX "registrations_event_code_unique";--> statement-breakpoint
CREATE UNIQUE INDEX "registrations_active_event_subject_unique" ON "registrations" USING btree ("event_id","logto_subject") WHERE "registrations"."status" <> 'cancelled';--> statement-breakpoint
CREATE UNIQUE INDEX "registrations_active_event_code_unique" ON "registrations" USING btree ("event_id","code") WHERE "registrations"."status" <> 'cancelled';
