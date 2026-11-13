ALTER TABLE "participant_payments" ADD COLUMN "transport_status" "payment_status";--> statement-breakpoint
-- Transport payment is one status again, written by the desks (paid in
-- advance) and by logistics (paid on the bus). Where both were recorded, the
-- desks' advance payment is kept. Idempotent: only fills rows not yet merged.
UPDATE "participant_payments" SET "transport_status" = COALESCE("transport_advance_status", "transport_on_bus_status") WHERE "transport_status" IS NULL;
