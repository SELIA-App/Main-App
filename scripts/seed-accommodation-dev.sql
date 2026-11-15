-- =============================================================================
-- DEV-ONLY seed script for the accommodation/logistics UI module.
--
-- Seeds realistic-volume data for the existing "IT 2026" event (slug: it-2026)
-- so the frontend accommodation screens can be exercised against something
-- closer to production scale than the 2 hand-made registrations.
--
-- Safe to run repeatedly: every INSERT targets the table's real unique
-- constraint via ON CONFLICT ... DO NOTHING, and all generated values are
-- deterministic (based on generate_series), so a second run is a no-op.
--
-- Local, disposable DB only:
--   PGPASSWORD=postgres psql -h localhost -p 5433 -U postgres -d registration \
--     -f scripts/seed-accommodation-dev.sql
--
-- NOTE on travel_groups: in the real app, travel_groups rows are materialised
-- lazily on read by syncTravelGroupsFn (backend/src/app/accommodation/
-- travelGroupFns.ts) -- one row per distinct school_id among an event's active
-- registrations, upserted via the same (event_id, school_id) unique index
-- this script targets. This script pre-creates those rows directly in SQL
-- (mirroring that function's naming: "<shortName|fullName> - <settlement>")
-- purely so group_placements below has a valid FK target without going
-- through the HTTP API. When the app later calls syncTravelGroupsFn for this
-- event, it will find these rows already present (same conflict target) and
-- simply reuse them -- no duplicates, no behavior change.
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. Hotels + event_hotels (capacities: Бета 220, Алфа 260, Гама 130)
-- -----------------------------------------------------------------------------

INSERT INTO hotels (name, short_name)
VALUES ('Хотел „Бета“', 'Бета'), ('Хотел „Алфа“', 'Алфа'), ('СПА хотел „Гама“', 'Гама')
ON CONFLICT (name) DO NOTHING;

INSERT INTO event_hotels (event_id, hotel_id, capacity, "position")
SELECT te.id, h.id, v.capacity, v."position"
FROM (SELECT id FROM events WHERE slug = 'it-2026') te
JOIN (VALUES
  ('Хотел „Бета“', 220, 1),
  ('Хотел „Алфа“', 260, 2),
  ('СПА хотел „Гама“', 130, 3)
) AS v(hotel_name, capacity, "position") ON true
JOIN hotels h ON h.name = v.hotel_name
ON CONFLICT (event_id, hotel_id) DO NOTHING;

-- -----------------------------------------------------------------------------
-- 2. Buses (5 named buses, capacities 50-60)
-- -----------------------------------------------------------------------------

INSERT INTO buses (event_id, name, operator, capacity, transportation_type, departure_point, departs_at)
SELECT te.id, v.bus_name, v.operator, v.capacity, v.transportation_type::transportation_type,
       v.departure_point, v.departs_at::timestamptz
FROM (SELECT id FROM events WHERE slug = 'it-2026') te
JOIN (VALUES
  ('Автобус А',       'Примерен Превоз 1 ЕООД', 55, 'organized_sofia',   'София, НДК',              '2026-10-15 06:00:00+02'),
  ('Автобус Б',          'Примерен Превоз 2 ООД',        52, 'organized_sofia',   'София, НДК',              '2026-10-15 06:15:00+02'),
  ('Автобус В',          'Примерен Превоз 3',         58, 'organized_plovdiv', 'Пловдив, Централна гара', '2026-10-15 06:30:00+02'),
  ('Автобус Г',       'Примерен Превоз 4 ЕООД',    50, 'organized_plovdiv', 'Пловдив, Централна гара', '2026-10-15 06:45:00+02'),
  ('Автобус Д',  'Примерен Превоз 5 ООД',         60, 'organized_sofia',   'София, НДК',              '2026-10-15 07:00:00+02')
) AS v(bus_name, operator, capacity, transportation_type, departure_point, departs_at) ON true
ON CONFLICT (event_id, name) DO NOTHING;

-- -----------------------------------------------------------------------------
-- 3. ~600 additional registrations spread across ~84 schools / ~38 settlements
-- -----------------------------------------------------------------------------

WITH te AS (
  SELECT id FROM events WHERE slug = 'it-2026'
),
ranked_settlements AS (
  SELECT settlement, count(*) AS cnt,
         row_number() OVER (ORDER BY count(*) DESC, settlement) AS srn
  FROM schools
  GROUP BY settlement
  HAVING count(*) >= 2
  ORDER BY cnt DESC
  LIMIT 38
),
candidate_schools AS (
  SELECT s.id, s.region, s.settlement, rs.srn,
         row_number() OVER (PARTITION BY s.settlement ORDER BY s.id) AS rn
  FROM schools s
  JOIN ranked_settlements rs USING (settlement)
),
selected_schools AS (
  -- top 8 settlements (by school count) contribute 3 schools each, the rest 2
  -- each: 8*3 + 30*2 = 84 schools across 38 settlements.
  SELECT id, region, settlement,
         row_number() OVER (ORDER BY settlement, id) AS idx
  FROM candidate_schools
  WHERE rn <= CASE WHEN srn <= 8 THEN 3 ELSE 2 END
),
school_count AS (
  SELECT count(*) AS n FROM selected_schools
),
series AS (
  SELECT n FROM generate_series(1, 600) AS n
)
INSERT INTO registrations (
  code, logto_subject, event_id, participation_role, category_id, subcategory_id,
  grade, school_id, region, settlement, diet, tshirt_size, transportation_type,
  accommodation_type, benefactor_type, status
)
SELECT
  lpad((30000 + series.n)::text, 5, '0'),
  'seed|' || lpad(series.n::text, 6, '0'),
  te.id,
  (CASE (series.n % 20)
     WHEN 19 THEN 'chaperone'
     WHEN 18 THEN 'parent'
     WHEN 17 THEN 'director'
     WHEN 16 THEN 'teacher'
     WHEN 15 THEN 'teacher'
     WHEN 14 THEN 'teacher'
     ELSE 'student'
   END)::participation_role,
  CASE WHEN (series.n % 20) < 14
       THEN (SELECT c.id FROM categories c WHERE c.event_id = te.id AND c.slug = 'programming' LIMIT 1)
       ELSE NULL END,
  CASE WHEN (series.n % 20) < 14
       THEN (SELECT sc.id FROM subcategories sc
             JOIN categories c ON c.id = sc.category_id
             WHERE c.event_id = te.id AND c.slug = 'programming' LIMIT 1)
       ELSE NULL END,
  CASE WHEN (series.n % 20) < 14 THEN 8 + (series.n % 5) ELSE NULL END,
  sel.id,
  sel.region,
  sel.settlement,
  (ARRAY['omnivore', 'no_pork', 'vegetarian']::diet[])[(series.n % 3) + 1],
  (ARRAY['xs', 's', 'm', 'l', 'xl', 'xxl']::tshirt_size[])[(series.n % 6) + 1],
  (ARRAY['personal', 'organized_sofia', 'organized_plovdiv']::transportation_type[])[(series.n % 3) + 1],
  (ARRAY['personal', 'organized']::accommodation_type[])[(series.n % 2) + 1],
  (ARRAY['school', 'organization', 'personal', 'none']::benefactor_type[])[(series.n % 4) + 1],
  (CASE
     WHEN series.n % 37 = 0 THEN 'cancelled'
     WHEN series.n % 25 = 0 THEN 'waitlisted'
     ELSE 'confirmed'
   END)::registration_status
FROM series
CROSS JOIN te
JOIN school_count ON true
JOIN selected_schools sel ON sel.idx = ((series.n - 1) % school_count.n) + 1
ON CONFLICT (event_id, logto_subject) DO NOTHING;

-- -----------------------------------------------------------------------------
-- 4. participants rows for the seeded registrations (subject + code only; no
--    PII -- names live in Logto, so they render as null/"—" in the UI, as
--    expected).
-- -----------------------------------------------------------------------------

INSERT INTO participants (logto_subject, code)
SELECT r.logto_subject, r.code
FROM registrations r
JOIN events e ON e.id = r.event_id
WHERE e.slug = 'it-2026' AND r.logto_subject LIKE 'seed|%'
ON CONFLICT (logto_subject) DO NOTHING;

-- -----------------------------------------------------------------------------
-- 5. participant_logistics -- spread across all four derived arrival states
--    plus will_attend = false, so every row tint appears in the UI.
-- -----------------------------------------------------------------------------

WITH te AS (
  SELECT id FROM events WHERE slug = 'it-2026'
),
regs AS (
  SELECT r.id, row_number() OVER (ORDER BY r.code) AS rn
  FROM registrations r
  JOIN te ON te.id = r.event_id
  WHERE r.status <> 'cancelled'
)
INSERT INTO participant_logistics (
  event_id, registration_id, will_attend,
  boarded_at, boarded_by, arrived_at, arrived_by, badge_issued_at, badge_issued_by
)
SELECT
  te.id,
  regs.id,
  CASE WHEN regs.rn % 15 = 0 THEN false ELSE true END,
  CASE WHEN regs.rn % 15 <> 0 AND regs.rn % 4 = 0
       THEN now() - (regs.rn || ' hours')::interval END,
  CASE WHEN regs.rn % 15 <> 0 AND regs.rn % 4 = 0 THEN 'seed|staff' END,
  CASE WHEN regs.rn % 15 <> 0 AND regs.rn % 4 = 0 AND regs.rn % 6 = 0
       THEN now() - (regs.rn || ' hours')::interval + interval '30 minutes' END,
  CASE WHEN regs.rn % 15 <> 0 AND regs.rn % 4 = 0 AND regs.rn % 6 = 0 THEN 'seed|staff' END,
  CASE WHEN regs.rn % 15 <> 0 AND regs.rn % 4 = 0 AND regs.rn % 6 = 0 AND regs.rn % 18 = 0
       THEN now() - (regs.rn || ' hours')::interval + interval '45 minutes' END,
  CASE WHEN regs.rn % 15 <> 0 AND regs.rn % 4 = 0 AND regs.rn % 6 = 0 AND regs.rn % 18 = 0
       THEN 'seed|staff' END
FROM regs
CROSS JOIN te
ON CONFLICT (registration_id) DO NOTHING;

-- -----------------------------------------------------------------------------
-- 6. participant_payments -- subset of registrations, spread across the
--    payment_status enum, leaving most registrations with no row at all (and
--    many rows with one of the two statuses left null).
-- -----------------------------------------------------------------------------

WITH te AS (
  SELECT id FROM events WHERE slug = 'it-2026'
),
regs AS (
  SELECT r.id, row_number() OVER (ORDER BY r.code) AS rn
  FROM registrations r
  JOIN te ON te.id = r.event_id
)
INSERT INTO participant_payments (event_id, registration_id, accommodation_status, transport_status, recorded_by)
SELECT
  te.id,
  regs.id,
  CASE WHEN regs.rn % 5 = 0
       THEN (ARRAY['cash', 'cash_invoice', 'bank_transfer', 'proforma', 'scholarship', 'paid_outbound', 'paid_return']::payment_status[])
              [((regs.rn / 5) % 7) + 1]
       END,
  CASE WHEN regs.rn % 7 = 0
       THEN (ARRAY['cash', 'cash_invoice', 'bank_transfer', 'proforma', 'scholarship', 'paid_outbound', 'paid_return']::payment_status[])
              [((regs.rn / 7) % 7) + 1]
       END,
  CASE WHEN regs.rn % 5 = 0 OR regs.rn % 7 = 0 THEN 'seed|staff' END
FROM regs
CROSS JOIN te
WHERE regs.rn % 5 = 0 OR regs.rn % 7 = 0
ON CONFLICT (registration_id) DO NOTHING;

-- -----------------------------------------------------------------------------
-- 7a. travel_groups -- see header note. One row per school with active
--     registrations in this event, matching the app's own naming + conflict
--     target so a later API read reuses these rows unchanged.
-- -----------------------------------------------------------------------------

WITH te AS (
  SELECT id FROM events WHERE slug = 'it-2026'
),
grouped_schools AS (
  SELECT DISTINCT r.school_id, s.short_name, s.full_name, s.settlement
  FROM registrations r
  JOIN te ON te.id = r.event_id
  JOIN schools s ON s.id = r.school_id
  WHERE r.status <> 'cancelled' AND r.school_id IS NOT NULL
)
INSERT INTO travel_groups (event_id, school_id, owner_registration_id, name)
SELECT te.id, gs.school_id, NULL,
       coalesce(nullif(trim(gs.short_name), ''), gs.full_name) || ' - ' || gs.settlement
FROM grouped_schools gs
CROSS JOIN te
ON CONFLICT (event_id, school_id) DO NOTHING;

-- -----------------------------------------------------------------------------
-- 7b. group_placements -- ~80% of travel groups placed across the 3 hotels,
--     ~20% left unplaced ("Без настаняване").
-- -----------------------------------------------------------------------------

WITH te AS (
  SELECT id FROM events WHERE slug = 'it-2026'
),
hotel_list AS (
  SELECT eh.id AS event_hotel_id, row_number() OVER (ORDER BY h.name) AS hidx
  FROM event_hotels eh
  JOIN hotels h ON h.id = eh.hotel_id
  JOIN te ON te.id = eh.event_id
),
hotel_count AS (
  SELECT count(*) AS n FROM hotel_list
),
groups AS (
  SELECT tg.id, row_number() OVER (ORDER BY tg.name) AS grn
  FROM travel_groups tg
  JOIN te ON te.id = tg.event_id
)
INSERT INTO group_placements (event_id, travel_group_id, event_hotel_id, source, pinned)
SELECT te.id, g.id, hl.event_hotel_id, 'algorithm', false
FROM groups g
CROSS JOIN te
JOIN hotel_count ON true
JOIN hotel_list hl ON hl.hidx = ((g.grn - 1) % hotel_count.n) + 1
WHERE g.grn % 5 <> 0
ON CONFLICT (travel_group_id) DO NOTHING;

-- -----------------------------------------------------------------------------
-- 8. bus_assignments -- ~215 registrations (those on organized transport)
--    spread across the 5 buses.
-- -----------------------------------------------------------------------------

WITH te AS (
  SELECT id FROM events WHERE slug = 'it-2026'
),
bus_list AS (
  SELECT b.id AS bus_id, row_number() OVER (ORDER BY b.name) AS bidx
  FROM buses b
  JOIN te ON te.id = b.event_id
),
bus_count AS (
  SELECT count(*) AS n FROM bus_list
),
eligible AS (
  SELECT r.id, row_number() OVER (ORDER BY r.code) AS rn
  FROM registrations r
  JOIN te ON te.id = r.event_id
  WHERE r.status <> 'cancelled'
    AND r.transportation_type IN ('organized_sofia', 'organized_plovdiv')
  LIMIT 215
)
INSERT INTO bus_assignments (event_id, registration_id, bus_id, source, pinned)
SELECT te.id, e.id, bl.bus_id, 'algorithm', false
FROM eligible e
CROSS JOIN te
JOIN bus_count ON true
JOIN bus_list bl ON bl.bidx = ((e.rn - 1) % bus_count.n) + 1
ON CONFLICT (registration_id) DO NOTHING;

-- -----------------------------------------------------------------------------
-- 9. A handful of rooms per hotel (free-text labels, incl. "5//2" and
--    "Къща 11-хол"), several left empty on purpose.
-- -----------------------------------------------------------------------------

WITH te AS (
  SELECT id FROM events WHERE slug = 'it-2026'
),
event_hotels_named AS (
  SELECT eh.id AS event_hotel_id, h.name AS hotel_name
  FROM event_hotels eh
  JOIN hotels h ON h.id = eh.hotel_id
  JOIN te ON te.id = eh.event_id
)
INSERT INTO rooms (event_hotel_id, label, capacity)
SELECT ehn.event_hotel_id, v.label, v.capacity
FROM event_hotels_named ehn
JOIN (VALUES
  ('Хотел „Бета“',    '101',          2),
  ('Хотел „Бета“',    '102',          3),
  ('Хотел „Бета“',    '5//2',         2),
  ('Хотел „Бета“',    '103',          2),
  ('Хотел „Бета“',    '104',          4),
  ('Хотел „Алфа“',     '201',          2),
  ('Хотел „Алфа“',     '202',          3),
  ('Хотел „Алфа“',     'Къща 11-хол',  6),
  ('Хотел „Алфа“',     '203',          2),
  ('Хотел „Алфа“',     '204',          2),
  ('СПА хотел „Гама“', '301',          2),
  ('СПА хотел „Гама“', '302',          2),
  ('СПА хотел „Гама“', '5//2',         3),
  ('СПА хотел „Гама“', '303',          2)
) AS v(hotel_name, label, capacity) ON v.hotel_name = ehn.hotel_name
ON CONFLICT (event_hotel_id, label) DO NOTHING;

-- -----------------------------------------------------------------------------
-- 10. room_assignments -- fill only the first two rooms of each hotel (up to
--     their capacity), leaving the rest of the rooms empty as drag-and-drop
--     targets.
-- -----------------------------------------------------------------------------

WITH te AS (
  SELECT id FROM events WHERE slug = 'it-2026'
),
placed_members AS (
  SELECT r.id AS registration_id, gp.event_hotel_id,
         row_number() OVER (PARTITION BY gp.event_hotel_id ORDER BY r.code) AS mrn
  FROM group_placements gp
  JOIN travel_groups tg ON tg.id = gp.travel_group_id
  JOIN registrations r ON r.school_id = tg.school_id AND r.event_id = tg.event_id
  JOIN te ON te.id = gp.event_id
  WHERE r.status <> 'cancelled'
),
hotel_rooms AS (
  SELECT id AS room_id, event_hotel_id, capacity,
         row_number() OVER (PARTITION BY event_hotel_id ORDER BY label) AS rrn
  FROM rooms
),
target_rooms AS (
  SELECT room_id, event_hotel_id, capacity, rrn
  FROM hotel_rooms
  WHERE rrn <= 2
),
assignments AS (
  SELECT pm.registration_id, tr.room_id, tr.capacity,
         row_number() OVER (PARTITION BY tr.room_id ORDER BY pm.mrn) AS seat
  FROM placed_members pm
  JOIN target_rooms tr
    ON tr.event_hotel_id = pm.event_hotel_id
   AND tr.rrn = ((pm.mrn - 1) % 2) + 1
)
INSERT INTO room_assignments (room_id, registration_id, assigned_by)
SELECT a.room_id, a.registration_id, 'seed|staff'
FROM assignments a
WHERE a.seat <= coalesce(a.capacity, 3)
ON CONFLICT (registration_id) DO NOTHING;

COMMIT;

-- ---------------------------------------------------------------------------
-- Pass 2: fill the detail fields the first pass left null.
--
-- Added after the UI surfaced them: ТИП ПРИДРУЖИТЕЛ, КОЙ ПЛАЩА and the invoice
-- block all read fields that pass 1 never populated, so those columns rendered
-- as em-dashes for every row and the screens looked broken rather than empty.
--
-- Deliberately NOT seeded here: names, phones, gender, birthdate. Those live in
-- Logto, not this database (see backend/src/core/ports/services/
-- participant-directory.ts) -- no amount of SQL will make them render.
-- Idempotent, like the rest of this file.
-- ---------------------------------------------------------------------------

BEGIN;

-- Invoice details for the payers that would actually issue one. A Bulgarian
-- EIK is 9 digits; derived from the row id so re-runs are stable.
UPDATE registrations r
SET benefactor_company_name = coalesce(
      r.benefactor_company_name,
      CASE r.benefactor_type
        WHEN 'school' THEN coalesce(s.short_name, s.full_name)
        ELSE (ARRAY[
          'Примерна организация ЕООД',
          'Технологика ЕАД',
          'Смарт Едюкейшън ООД',
          'Фондация "Образование и бъдеще"',
          'Дигитал Академи ООД'
        ])[1 + (('x' || substr(md5(r.id::text), 1, 8))::bit(32)::bigint % 5)]
      END
    ),
    benefactor_eik = coalesce(
      r.benefactor_eik,
      lpad((('x' || substr(md5(r.id::text || 'eik'), 1, 8))::bit(32)::bigint % 1000000000)::text, 9, '0')
    )
FROM schools s
WHERE s.id = r.school_id
  AND r.benefactor_type IN ('school', 'organization')
  AND (r.benefactor_company_name IS NULL OR r.benefactor_eik IS NULL);

-- Organizations with no school on the registration still need a payer name.
UPDATE registrations r
SET benefactor_company_name = coalesce(r.benefactor_company_name, 'Технологика ЕАД'),
    benefactor_eik = coalesce(
      r.benefactor_eik,
      lpad((('x' || substr(md5(r.id::text || 'eik'), 1, 8))::bit(32)::bigint % 1000000000)::text, 9, '0')
    )
WHERE r.benefactor_type IN ('school', 'organization')
  AND (r.benefactor_company_name IS NULL OR r.benefactor_eik IS NULL);

-- Pickup point, which is what the legacy free-text transport note carried.
UPDATE registrations
SET transportation_details = CASE transportation_type
      WHEN 'organized_sofia'   THEN 'Сборен пункт: НДК, 07:00'
      WHEN 'organized_plovdiv' THEN 'Сборен пункт: Хотел „Делта“, Пловдив, 07:30'
    END
WHERE transportation_type IN ('organized_sofia', 'organized_plovdiv')
  AND transportation_details IS NULL;

-- Guardian links: every student is accompanied by an adult from their own
-- school. This is load-bearing beyond the ПРИДРУЖИТЕЛ column -- travel-group
-- membership resolves guardian links over connected components, so with none
-- set, no guardian is ever pulled into their child's group.
WITH adult AS (
  SELECT DISTINCT ON (r.school_id)
         r.school_id, r.logto_subject
  FROM registrations r
  WHERE r.participation_role <> 'student'
    AND r.school_id IS NOT NULL
  ORDER BY r.school_id, r.created_at
)
UPDATE registrations r
SET guardian_subject = a.logto_subject
FROM adult a
WHERE a.school_id = r.school_id
  AND r.participation_role = 'student'
  AND r.guardian_subject IS NULL;

COMMIT;
