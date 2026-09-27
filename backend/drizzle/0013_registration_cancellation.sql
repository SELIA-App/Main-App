ALTER TABLE "registrations" ALTER COLUMN "status" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "registrations" ALTER COLUMN "status" SET DEFAULT 'confirmed'::text;--> statement-breakpoint
DROP TYPE "public"."registration_status";--> statement-breakpoint
CREATE TYPE "public"."registration_status" AS ENUM('confirmed', 'waitlisted', 'cancelled_by_participant', 'cancelled_by_admin');--> statement-breakpoint
ALTER TABLE "registrations" ALTER COLUMN "status" SET DEFAULT 'confirmed'::"public"."registration_status";--> statement-breakpoint
ALTER TABLE "registrations" ALTER COLUMN "status" SET DATA TYPE "public"."registration_status" USING "status"::"public"."registration_status";--> statement-breakpoint
DROP INDEX "registrations_event_subject_unique";--> statement-breakpoint
DROP INDEX "registrations_event_code_unique";--> statement-breakpoint
ALTER TABLE "registrations" ADD COLUMN "cancellation_reason" text;--> statement-breakpoint
ALTER TABLE "registrations" ADD COLUMN "cancelled_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "registrations" ADD COLUMN "cancelled_by_subject" text;--> statement-breakpoint
CREATE UNIQUE INDEX "registrations_active_event_subject_unique" ON "registrations" USING btree ("event_id","logto_subject") WHERE "registrations"."status" in ('confirmed', 'waitlisted');--> statement-breakpoint
CREATE UNIQUE INDEX "registrations_active_event_code_unique" ON "registrations" USING btree ("event_id","code") WHERE "registrations"."status" in ('confirmed', 'waitlisted');