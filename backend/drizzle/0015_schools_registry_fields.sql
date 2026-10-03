-- Fields from the МОН institutions register, and the school type folded into
-- `schools` as text (the school_types lookup table is dropped).
ALTER TABLE "schools" ADD COLUMN "eik" varchar(16);--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "type" varchar(128);--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "registered_address" text;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "activity_address" text;--> statement-breakpoint
-- Carry each school's current classification over as text.
UPDATE "schools" s
SET "type" = st."name"
FROM "school_types" st
WHERE st."id" = s."type_id";--> statement-breakpoint
ALTER TABLE "schools" ALTER COLUMN "type" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" DROP CONSTRAINT "schools_type_id_school_types_id_fk";--> statement-breakpoint
ALTER TABLE "schools" DROP COLUMN "type_id";--> statement-breakpoint
DROP TABLE "school_types";
