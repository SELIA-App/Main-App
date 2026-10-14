-- Every event gets a short name (≤10 chars) for the accommodation console's
-- top bar. Existing events take the first 10 characters of their name.
ALTER TABLE "events" ADD COLUMN "short_name" text;--> statement-breakpoint
UPDATE "events" SET "short_name" = rtrim(left(btrim("name"), 10)) WHERE "short_name" IS NULL;--> statement-breakpoint
ALTER TABLE "events" ALTER COLUMN "short_name" SET NOT NULL;
