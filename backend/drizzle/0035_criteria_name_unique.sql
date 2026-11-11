-- A criterion name is unique within a category + age group, across phases,
-- ignoring case and surrounding spaces. NULLS NOT DISTINCT (Postgres 15+) so a
-- null event (template) or null age group still collides. The index fails if
-- the table already holds duplicates; none existed when this was written.
CREATE UNIQUE INDEX "criteria_name_unique" ON "criteria" USING btree ("event_id","category_id","subcategory_id",lower(btrim("name"))) NULLS NOT DISTINCT;
