ALTER TABLE "participants" ADD COLUMN "code" text;--> statement-breakpoint
ALTER TABLE "participants" ADD CONSTRAINT "participants_code_unique" UNIQUE("code");