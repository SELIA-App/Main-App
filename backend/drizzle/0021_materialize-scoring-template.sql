ALTER TABLE "criteria" ALTER COLUMN "event_id" DROP NOT NULL;--> statement-breakpoint

INSERT INTO criteria (
  event_id,
  category_id,
  name,
  is_automatic,
  max_points,
  position
)
SELECT
  category.event_id,
  category.id,
  COALESCE((criterion.value ->> 'label'), 'Criteria'),
  COALESCE((criterion.value ->> 'computed')::boolean, false),
  COALESCE((criterion.value ->> 'maxPoints')::double precision, 0),
  (criterion.ordinality - 1)::integer
FROM categories AS category
CROSS JOIN LATERAL jsonb_array_elements(
  COALESCE(category.score_template -> 'criteria', '[]'::jsonb)
) WITH ORDINALITY AS criterion(value, ordinality)
WHERE
  category.score_template IS NOT NULL
  AND NOT EXISTS (
    SELECT FROM criteria WHERE
      criteria.event_id = category.event_id AND
      criteria.category_id = category.id AND
      criteria.name = (criterion.value ->> 'label')
  );--> statement-breakpoint

ALTER TABLE "categories" DROP COLUMN IF EXISTS "score_template";
