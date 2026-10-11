-- `minScore` was an unused display-only property of score-template criteria.
-- Remove it from existing category JSON so API responses match the simplified
-- contract as soon as this migration is applied.
UPDATE "categories"
SET "score_template" = jsonb_set(
	"score_template",
	'{criteria}',
	(
		SELECT COALESCE(jsonb_agg(criterion - 'minScore'), '[]'::jsonb)
		FROM jsonb_array_elements("score_template"->'criteria') AS criterion
	)
)
WHERE "score_template" IS NOT NULL
	AND jsonb_typeof("score_template"->'criteria') = 'array'
	AND EXISTS (
		SELECT 1
		FROM jsonb_array_elements("score_template"->'criteria') AS criterion
		WHERE criterion ? 'minScore'
	);
