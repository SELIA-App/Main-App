CREATE TABLE "work_declaration_signatures" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"declaration_id" uuid NOT NULL,
	"subject" text NOT NULL,
	"signed_on" date NOT NULL,
	"recorded_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "work_declarations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"validity_days" integer,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "work_declarations_name_len" CHECK (char_length("work_declarations"."name") between 1 and 200),
	CONSTRAINT "work_declarations_description_len" CHECK (char_length("work_declarations"."description") <= 2000),
	CONSTRAINT "work_declarations_validity_days_range" CHECK ("work_declarations"."validity_days" is null or "work_declarations"."validity_days" between 1 and 36500)
);
--> statement-breakpoint
ALTER TABLE "work_declaration_signatures" ADD CONSTRAINT "work_declaration_signatures_declaration_id_work_declarations_id_fk" FOREIGN KEY ("declaration_id") REFERENCES "public"."work_declarations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "work_declaration_signatures_unique" ON "work_declaration_signatures" USING btree ("declaration_id","subject","signed_on");--> statement-breakpoint
CREATE INDEX "work_declaration_signatures_subject_idx" ON "work_declaration_signatures" USING btree ("subject");--> statement-breakpoint
CREATE UNIQUE INDEX "work_declarations_name_unique" ON "work_declarations" USING btree ("name");