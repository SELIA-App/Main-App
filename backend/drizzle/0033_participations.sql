CREATE TABLE "category_labels" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"category_id" uuid NOT NULL,
	"name" text NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "participations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"registration_id" uuid NOT NULL,
	"is_main" boolean NOT NULL,
	"category_id" uuid,
	"subcategory_id" uuid,
	"participant_group_id" uuid,
	"category_label_id" uuid,
	"turned_in_at" timestamp with time zone,
	"turned_in_by_subject" text,
	"certificate_written" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "participations_main_or_category" CHECK ("participations"."is_main" or "participations"."category_id" is not null)
);
--> statement-breakpoint
ALTER TABLE "categories" ADD COLUMN "additional_only" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "categories" ADD COLUMN "hidden_from_public" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "categories" ADD COLUMN "allowed_roles" "participation_role"[];--> statement-breakpoint
ALTER TABLE "categories" ADD COLUMN "requires_category_id" uuid;--> statement-breakpoint
ALTER TABLE "category_labels" ADD CONSTRAINT "category_labels_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "participations" ADD CONSTRAINT "participations_registration_id_registrations_id_fk" FOREIGN KEY ("registration_id") REFERENCES "public"."registrations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "participations" ADD CONSTRAINT "participations_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "participations" ADD CONSTRAINT "participations_subcategory_id_subcategories_id_fk" FOREIGN KEY ("subcategory_id") REFERENCES "public"."subcategories"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "participations" ADD CONSTRAINT "participations_participant_group_id_participant_groups_id_fk" FOREIGN KEY ("participant_group_id") REFERENCES "public"."participant_groups"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "participations" ADD CONSTRAINT "participations_category_label_id_category_labels_id_fk" FOREIGN KEY ("category_label_id") REFERENCES "public"."category_labels"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "category_labels_category_name_unique" ON "category_labels" USING btree ("category_id","name");--> statement-breakpoint
CREATE UNIQUE INDEX "participations_registration_main_unique" ON "participations" USING btree ("registration_id") WHERE "participations"."is_main";--> statement-breakpoint
CREATE UNIQUE INDEX "participations_registration_category_unique" ON "participations" USING btree ("registration_id","category_id");--> statement-breakpoint
CREATE INDEX "participations_category_idx" ON "participations" USING btree ("category_id");--> statement-breakpoint
CREATE INDEX "participations_group_idx" ON "participations" USING btree ("participant_group_id");--> statement-breakpoint
ALTER TABLE "categories" ADD CONSTRAINT "categories_requires_category_id_categories_id_fk" FOREIGN KEY ("requires_category_id") REFERENCES "public"."categories"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
-- Backfill: every registration (cancelled ones included) gets its main participation.
INSERT INTO "participations" ("registration_id", "is_main", "category_id", "subcategory_id", "participant_group_id", "turned_in_at", "certificate_written", "created_at", "updated_at")
SELECT "id", true, "category_id", "subcategory_id", "participant_group_id", "turned_in_at", "certificate_written", "created_at", "updated_at"
FROM "registrations";
