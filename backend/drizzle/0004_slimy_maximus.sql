-- Drop the "pending" registration status and add a 5-digit participant code.
-- Hand-adjusted from the generated diff to migrate existing rows safely:
--   * remap any "pending" registrations to "confirmed" before recreating the enum
--   * backfill "code" for existing rows (unique within each event) before NOT NULL

ALTER TABLE "registrations" ALTER COLUMN "status" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "registrations" ALTER COLUMN "status" SET DEFAULT 'confirmed'::text;--> statement-breakpoint
UPDATE "registrations" SET "status" = 'confirmed' WHERE "status" = 'pending';--> statement-breakpoint
DROP TYPE "public"."registration_status";--> statement-breakpoint
CREATE TYPE "public"."registration_status" AS ENUM('confirmed', 'cancelled', 'waitlisted');--> statement-breakpoint
ALTER TABLE "registrations" ALTER COLUMN "status" SET DEFAULT 'confirmed'::"public"."registration_status";--> statement-breakpoint
ALTER TABLE "registrations" ALTER COLUMN "status" SET DATA TYPE "public"."registration_status" USING "status"::"public"."registration_status";--> statement-breakpoint
ALTER TABLE "registrations" ADD COLUMN "code" text;--> statement-breakpoint
WITH numbered AS (
  SELECT "id", (10000 + row_number() OVER (PARTITION BY "event_id" ORDER BY "created_at", "id"))::text AS code
  FROM "registrations"
)
UPDATE "registrations" r SET "code" = numbered.code FROM numbered WHERE numbered."id" = r."id";--> statement-breakpoint
ALTER TABLE "registrations" ALTER COLUMN "code" SET NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "registrations_event_code_unique" ON "registrations" USING btree ("event_id","code");
