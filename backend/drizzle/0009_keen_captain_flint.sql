CREATE TYPE "public"."payment_status" AS ENUM('cash', 'cash_invoice', 'bank_transfer', 'proforma', 'scholarship', 'paid_outbound', 'paid_return');--> statement-breakpoint
CREATE TYPE "public"."placement_run_mode" AS ENUM('incremental', 'reset');--> statement-breakpoint
CREATE TYPE "public"."placement_run_status" AS ENUM('proposed', 'committed', 'discarded');--> statement-breakpoint
CREATE TYPE "public"."placement_source" AS ENUM('algorithm', 'manual');--> statement-breakpoint
CREATE TABLE "bus_assignments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"registration_id" uuid NOT NULL,
	"bus_id" uuid NOT NULL,
	"source" "placement_source" DEFAULT 'algorithm' NOT NULL,
	"pinned" boolean DEFAULT false NOT NULL,
	"run_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "buses" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"name" text NOT NULL,
	"operator" text,
	"capacity" integer,
	"transportation_type" "transportation_type" NOT NULL,
	"departure_point" text,
	"departs_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "event_hotels" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"hotel_id" uuid NOT NULL,
	"capacity" integer,
	"position" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "group_placements" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"travel_group_id" uuid NOT NULL,
	"event_hotel_id" uuid NOT NULL,
	"source" "placement_source" DEFAULT 'algorithm' NOT NULL,
	"pinned" boolean DEFAULT false NOT NULL,
	"run_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "hotels" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"short_name" text,
	"address" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "hotels_name_unique" UNIQUE("name")
);
--> statement-breakpoint
CREATE TABLE "participant_logistics" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"registration_id" uuid NOT NULL,
	"will_attend" boolean DEFAULT true NOT NULL,
	"boarded_at" timestamp with time zone,
	"boarded_by" text,
	"arrived_at" timestamp with time zone,
	"arrived_by" text,
	"badge_issued_at" timestamp with time zone,
	"badge_issued_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "participant_payments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"registration_id" uuid NOT NULL,
	"accommodation_status" "payment_status",
	"transport_status" "payment_status",
	"recorded_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "placement_runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"status" "placement_run_status" DEFAULT 'proposed' NOT NULL,
	"mode" "placement_run_mode" DEFAULT 'incremental' NOT NULL,
	"params" jsonb,
	"diff" jsonb,
	"created_by" text,
	"committed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "room_assignments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"room_id" uuid NOT NULL,
	"registration_id" uuid NOT NULL,
	"assigned_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "rooms" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_hotel_id" uuid NOT NULL,
	"label" text NOT NULL,
	"capacity" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "travel_group_overrides" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"registration_id" uuid NOT NULL,
	"travel_group_id" uuid NOT NULL,
	"assigned_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "travel_groups" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"school_id" uuid,
	"owner_registration_id" uuid,
	"name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "bus_assignments" ADD CONSTRAINT "bus_assignments_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bus_assignments" ADD CONSTRAINT "bus_assignments_registration_id_registrations_id_fk" FOREIGN KEY ("registration_id") REFERENCES "public"."registrations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bus_assignments" ADD CONSTRAINT "bus_assignments_bus_id_buses_id_fk" FOREIGN KEY ("bus_id") REFERENCES "public"."buses"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bus_assignments" ADD CONSTRAINT "bus_assignments_run_id_placement_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."placement_runs"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "buses" ADD CONSTRAINT "buses_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_hotels" ADD CONSTRAINT "event_hotels_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_hotels" ADD CONSTRAINT "event_hotels_hotel_id_hotels_id_fk" FOREIGN KEY ("hotel_id") REFERENCES "public"."hotels"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "group_placements" ADD CONSTRAINT "group_placements_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "group_placements" ADD CONSTRAINT "group_placements_travel_group_id_travel_groups_id_fk" FOREIGN KEY ("travel_group_id") REFERENCES "public"."travel_groups"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "group_placements" ADD CONSTRAINT "group_placements_event_hotel_id_event_hotels_id_fk" FOREIGN KEY ("event_hotel_id") REFERENCES "public"."event_hotels"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "group_placements" ADD CONSTRAINT "group_placements_run_id_placement_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."placement_runs"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "participant_logistics" ADD CONSTRAINT "participant_logistics_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "participant_logistics" ADD CONSTRAINT "participant_logistics_registration_id_registrations_id_fk" FOREIGN KEY ("registration_id") REFERENCES "public"."registrations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "participant_payments" ADD CONSTRAINT "participant_payments_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "participant_payments" ADD CONSTRAINT "participant_payments_registration_id_registrations_id_fk" FOREIGN KEY ("registration_id") REFERENCES "public"."registrations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "placement_runs" ADD CONSTRAINT "placement_runs_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "room_assignments" ADD CONSTRAINT "room_assignments_room_id_rooms_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."rooms"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "room_assignments" ADD CONSTRAINT "room_assignments_registration_id_registrations_id_fk" FOREIGN KEY ("registration_id") REFERENCES "public"."registrations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rooms" ADD CONSTRAINT "rooms_event_hotel_id_event_hotels_id_fk" FOREIGN KEY ("event_hotel_id") REFERENCES "public"."event_hotels"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "travel_group_overrides" ADD CONSTRAINT "travel_group_overrides_registration_id_registrations_id_fk" FOREIGN KEY ("registration_id") REFERENCES "public"."registrations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "travel_group_overrides" ADD CONSTRAINT "travel_group_overrides_travel_group_id_travel_groups_id_fk" FOREIGN KEY ("travel_group_id") REFERENCES "public"."travel_groups"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "travel_groups" ADD CONSTRAINT "travel_groups_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "travel_groups" ADD CONSTRAINT "travel_groups_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "travel_groups" ADD CONSTRAINT "travel_groups_owner_registration_id_registrations_id_fk" FOREIGN KEY ("owner_registration_id") REFERENCES "public"."registrations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "bus_assignments_registration_unique" ON "bus_assignments" USING btree ("registration_id");--> statement-breakpoint
CREATE INDEX "bus_assignments_event_bus_idx" ON "bus_assignments" USING btree ("event_id","bus_id");--> statement-breakpoint
CREATE UNIQUE INDEX "buses_event_name_unique" ON "buses" USING btree ("event_id","name");--> statement-breakpoint
CREATE UNIQUE INDEX "event_hotels_event_hotel_unique" ON "event_hotels" USING btree ("event_id","hotel_id");--> statement-breakpoint
CREATE UNIQUE INDEX "group_placements_travel_group_unique" ON "group_placements" USING btree ("travel_group_id");--> statement-breakpoint
CREATE INDEX "group_placements_event_hotel_idx" ON "group_placements" USING btree ("event_id","event_hotel_id");--> statement-breakpoint
CREATE UNIQUE INDEX "participant_logistics_registration_unique" ON "participant_logistics" USING btree ("registration_id");--> statement-breakpoint
CREATE INDEX "participant_logistics_event_idx" ON "participant_logistics" USING btree ("event_id");--> statement-breakpoint
CREATE UNIQUE INDEX "participant_payments_registration_unique" ON "participant_payments" USING btree ("registration_id");--> statement-breakpoint
CREATE INDEX "participant_payments_event_idx" ON "participant_payments" USING btree ("event_id");--> statement-breakpoint
CREATE INDEX "placement_runs_event_status_idx" ON "placement_runs" USING btree ("event_id","status");--> statement-breakpoint
CREATE UNIQUE INDEX "room_assignments_registration_unique" ON "room_assignments" USING btree ("registration_id");--> statement-breakpoint
CREATE INDEX "room_assignments_room_idx" ON "room_assignments" USING btree ("room_id");--> statement-breakpoint
CREATE UNIQUE INDEX "rooms_event_hotel_label_unique" ON "rooms" USING btree ("event_hotel_id","label");--> statement-breakpoint
CREATE UNIQUE INDEX "travel_group_overrides_registration_unique" ON "travel_group_overrides" USING btree ("registration_id");--> statement-breakpoint
CREATE UNIQUE INDEX "travel_groups_event_school_unique" ON "travel_groups" USING btree ("event_id","school_id");--> statement-breakpoint
CREATE UNIQUE INDEX "travel_groups_owner_registration_unique" ON "travel_groups" USING btree ("owner_registration_id");