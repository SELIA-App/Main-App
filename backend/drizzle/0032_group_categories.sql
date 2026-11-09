ALTER TABLE "categories" ADD COLUMN "is_group" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "categories" ADD COLUMN "max_group_size" integer;--> statement-breakpoint
ALTER TABLE "categories" ADD COLUMN "group_forming_deadline" timestamp with time zone;