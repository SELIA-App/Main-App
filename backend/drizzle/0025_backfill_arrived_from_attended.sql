-- Arrival merge (permissions plan §6): `participant_logistics.arrived_at` becomes
-- the single source of arrival. Every registration marked `attended` without an
-- arrival gets one, stamped with when the registration last changed. Idempotent:
-- a re-run finds no `attended` registration without `arrived_at`.
INSERT INTO "participant_logistics" ("event_id", "registration_id", "arrived_at")
SELECT "event_id", "id", "updated_at"
FROM "registrations"
WHERE "attended" = true
ON CONFLICT ("registration_id") DO UPDATE
SET "arrived_at" = EXCLUDED."arrived_at", "updated_at" = now()
WHERE "participant_logistics"."arrived_at" IS NULL;
