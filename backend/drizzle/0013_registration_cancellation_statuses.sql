DROP INDEX "registrations_active_event_subject_unique";--> statement-breakpoint
DROP INDEX "registrations_active_event_code_unique";--> statement-breakpoint
ALTER TABLE "registrations" ALTER COLUMN "status" DROP DEFAULT;--> statement-breakpoint
CREATE TYPE "public"."registration_status_new" AS ENUM('confirmed', 'waitlisted', 'cancelled_by_participant', 'cancelled_by_admin');--> statement-breakpoint
ALTER TABLE "registrations" ALTER COLUMN "status" SET DATA TYPE "public"."registration_status_new" USING (
  CASE
    WHEN "status"::text = 'cancelled' AND "cancellation_source"::text = 'participant' THEN 'cancelled_by_participant'
    WHEN "status"::text = 'cancelled' THEN 'cancelled_by_admin'
    ELSE "status"::text
  END
)::"public"."registration_status_new";--> statement-breakpoint
ALTER TYPE "public"."registration_status" RENAME TO "registration_status_old";--> statement-breakpoint
ALTER TYPE "public"."registration_status_new" RENAME TO "registration_status";--> statement-breakpoint
ALTER TABLE "registrations" ALTER COLUMN "status" SET DEFAULT 'confirmed'::"public"."registration_status";--> statement-breakpoint
DROP TYPE "public"."registration_status_old";--> statement-breakpoint
ALTER TABLE "registrations" DROP COLUMN "cancellation_source";--> statement-breakpoint
DROP TYPE "public"."cancellation_source";--> statement-breakpoint
CREATE UNIQUE INDEX "registrations_active_event_subject_unique" ON "registrations" USING btree ("event_id","logto_subject") WHERE "registrations"."status" in ('confirmed', 'waitlisted');--> statement-breakpoint
CREATE UNIQUE INDEX "registrations_active_event_code_unique" ON "registrations" USING btree ("event_id","code") WHERE "registrations"."status" in ('confirmed', 'waitlisted');
