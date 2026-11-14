CREATE TYPE "public"."certificate_status" AS ENUM('not_written', 'written', 'handwritten');--> statement-breakpoint
ALTER TABLE "participations" ADD COLUMN "certificate_status" "certificate_status" DEFAULT 'not_written' NOT NULL;--> statement-breakpoint
UPDATE "participations" SET "certificate_status" = 'written' WHERE "certificate_written";--> statement-breakpoint
ALTER TABLE "participations" DROP COLUMN "certificate_written";