ALTER TABLE "participant_payments" ADD COLUMN "transport_advance_status" "payment_status";--> statement-breakpoint
ALTER TABLE "participant_payments" ADD COLUMN "transport_on_bus_status" "payment_status";--> statement-breakpoint
-- The single transport_status was mostly recorded by the bus conductors (the
-- legacy "В автобуса" values), so it becomes "paid on the bus"; "paid in
-- advance" starts empty. Idempotent: only fills rows not yet split.
UPDATE "participant_payments" SET "transport_on_bus_status" = "transport_status" WHERE "transport_on_bus_status" IS NULL AND "transport_status" IS NOT NULL;
