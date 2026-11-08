-- Data only. A non-student's main participation is their certificate for taking
-- part and has no category (ADR 0014): what they competed in moves to an
-- additional participation. `certificate_written` stays on the main one. Scores
-- are keyed by registration and criterion and are not touched. The old columns
-- of "registrations" stay until the later migration that drops them.
CREATE TEMPORARY TABLE "non_student_main_moved" AS
SELECT p."registration_id", p."category_id", p."subcategory_id", p."participant_group_id",
       p."category_label_id", p."turned_in_at", p."turned_in_by_subject"
FROM "participations" p
JOIN "registrations" r ON r."id" = p."registration_id"
WHERE p."is_main" AND p."category_id" IS NOT NULL AND r."participation_role" <> 'student';--> statement-breakpoint
-- Emptied first: a registration holds one participation per category.
UPDATE "participations" p
SET "category_id" = NULL, "subcategory_id" = NULL, "participant_group_id" = NULL,
    "category_label_id" = NULL, "turned_in_at" = NULL, "turned_in_by_subject" = NULL,
    "updated_at" = now()
FROM "non_student_main_moved" m
WHERE p."registration_id" = m."registration_id" AND p."is_main";--> statement-breakpoint
INSERT INTO "participations" ("registration_id", "is_main", "category_id", "subcategory_id",
  "participant_group_id", "category_label_id", "turned_in_at", "turned_in_by_subject")
SELECT "registration_id", false, "category_id", "subcategory_id", "participant_group_id",
  "category_label_id", "turned_in_at", "turned_in_by_subject"
FROM "non_student_main_moved";--> statement-breakpoint
DROP TABLE "non_student_main_moved";
