-- Test data for scripts/copy-event.mjs (see scripts/copy-event-test.sh).
-- Load into a THROWAWAY, freshly migrated database only. All ids are fixed so
-- the test can look for them: source ids start with 'a' + 7 zeros-style groups.
--
-- Event 1 "selia-2026"  : the event to copy (groups, participations, labels,
--                         additional categories, scores, a substitution-cancelled
--                         registration with an embedded reference string, travel
--                         groups, hotels, rooms, buses, schedule, team, audit).
-- Event 2 "other-2026"  : unrelated; must never be copied.

-- helper to build readable fixed uuids: u(1) -> a0000000-0000-0000-0000-000000000001
create function pg_temp.u(n int) returns uuid language sql immutable as
$$ select ('a0000000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid $$;

insert into event_types (id, name) values (pg_temp.u(1), 'IT');

insert into events (id, name, short_name, slug, event_type_id, status)
values (pg_temp.u(10), 'SELIA 2026', 'SELIA26', 'selia-2026', pg_temp.u(1), 'open'),
       (pg_temp.u(11), 'Other 2026', 'OTH26', 'other-2026', pg_temp.u(1), 'open');

-- template category of the event type (shared, not owned by any event)
insert into categories (id, event_type_id, name, slug) values (pg_temp.u(20), pg_temp.u(1), 'Template', 'template');

-- event 1 categories (cat 22 requires cat 21: self reference; cat 23 is a group category)
insert into categories (id, event_id, name, slug, is_group, max_group_size, additional_only) values
  (pg_temp.u(21), pg_temp.u(10), 'Programming', 'programming', false, null, false),
  (pg_temp.u(22), pg_temp.u(10), 'Robots', 'robots', false, null, true),
  (pg_temp.u(23), pg_temp.u(10), 'Teams', 'teams', true, 3, false);
update categories set requires_category_id = pg_temp.u(21) where id = pg_temp.u(22);
insert into categories (id, event_id, name, slug) values (pg_temp.u(24), pg_temp.u(11), 'Unrelated', 'unrelated');

insert into subcategories (id, category_id, name, min_grade, max_grade) values
  (pg_temp.u(30), pg_temp.u(21), '8-9', 8, 9), (pg_temp.u(31), pg_temp.u(24), 'x', 1, 2);

insert into phases (id, event_id, slug, name) values
  (pg_temp.u(40), pg_temp.u(10), 'standard', 'Standard'), (pg_temp.u(41), pg_temp.u(11), 'standard', 'Standard');
update events set current_scoring_phase_id = pg_temp.u(40) where id = pg_temp.u(10);

insert into criteria (id, event_id, category_id, subcategory_id, phase_id, name, max_points) values
  (pg_temp.u(50), pg_temp.u(10), pg_temp.u(21), pg_temp.u(30), pg_temp.u(40), 'Quality', 10),
  (pg_temp.u(51), null, pg_temp.u(23), null, null, 'Teamwork', 5),
  (pg_temp.u(52), pg_temp.u(11), pg_temp.u(24), null, pg_temp.u(41), 'Other', 5);
insert into event_scoring_configs (id, event_id, category_id, subcategory_id) values
  (pg_temp.u(55), pg_temp.u(10), pg_temp.u(21), pg_temp.u(30));
insert into jury_assignments (id, event_id, category_id, phase_id, jury_subject) values
  (pg_temp.u(56), pg_temp.u(10), pg_temp.u(21), pg_temp.u(40), 'logto-jury-1');
insert into category_labels (id, category_id, name) values (pg_temp.u(57), pg_temp.u(23), 'Label A');

insert into participant_groups (id, event_id, category_id, name) values
  (pg_temp.u(60), pg_temp.u(10), pg_temp.u(23), 'Team Alpha');

-- people
insert into participants (logto_subject, code) values
  ('logto-s1', '10001'), ('logto-s2', '10002'), ('logto-s3', '10003'), ('logto-t4', '10004'), ('logto-o5', '10005');

-- schools / hotels are the migration-seeded catalog: pick real rows
create temp table pick as select id, row_number() over (order by instid) rn from schools where instid is not null limit 2;

insert into registrations (id, code, logto_subject, event_id, participation_role, grade, school_id,
                           guardian_subject, status, cancellation_reason, cancelled_at, cancelled_by_subject,
                           transportation_options)
values
  (pg_temp.u(70), '10001', 'logto-s1', pg_temp.u(10), 'student', 8, (select id from pick where rn = 1), 'logto-guardian-1', 'confirmed', null, null, null,
     jsonb_build_object(pg_temp.u(95)::text, 'Sofia stop')),
  (pg_temp.u(71), '10002', 'logto-s2', pg_temp.u(10), 'student', 9, (select id from pick where rn = 1), null, 'cancelled_by_admin',
     '[ref:' || pg_temp.u(72) || ';bus:' || pg_temp.u(90) || '|Bus 1;group:' || pg_temp.u(80) || '|Group 1]', now(), 'logto-admin-1', null),
  (pg_temp.u(72), '10003', 'logto-s3', pg_temp.u(10), 'student', 9, (select id from pick where rn = 2), null, 'confirmed', null, null, null, null),
  (pg_temp.u(73), '10004', 'logto-t4', pg_temp.u(10), 'teacher', null, (select id from pick where rn = 1), null, 'confirmed', null, null, null, null),
  (pg_temp.u(74), '10005', 'logto-o5', pg_temp.u(11), 'student', 8, (select id from pick where rn = 2), null, 'confirmed', null, null, null, null);

insert into participations (id, registration_id, is_main, category_id, subcategory_id, participant_group_id, category_label_id, turned_in_by_subject) values
  (pg_temp.u(75), pg_temp.u(70), true, pg_temp.u(21), pg_temp.u(30), null, null, 'logto-staff-1'),
  (pg_temp.u(76), pg_temp.u(70), false, pg_temp.u(22), null, null, null, null),
  (pg_temp.u(77), pg_temp.u(72), true, pg_temp.u(23), null, pg_temp.u(60), pg_temp.u(57), null),
  (pg_temp.u(78), pg_temp.u(73), true, pg_temp.u(20), null, null, null, null),  -- main category = the event type's TEMPLATE category (shared)
  (pg_temp.u(79), pg_temp.u(74), true, pg_temp.u(24), null, null, null, null);

insert into scores (id, registration_id, criterion_id, jury_subject, value, is_finished) values
  (pg_temp.u(100), pg_temp.u(70), pg_temp.u(50), 'logto-jury-1', 7.5, true),
  (pg_temp.u(101), pg_temp.u(72), pg_temp.u(51), 'logto-jury-1', 4, false),
  (pg_temp.u(102), pg_temp.u(74), pg_temp.u(52), 'logto-jury-1', 3, true);

-- logistics: hotels (shared catalog), travel groups, buses, rooms
insert into event_hotels (id, event_id, hotel_id, capacity) select pg_temp.u(85), pg_temp.u(10), id, 100 from hotels where name like '%Алфа%';
insert into event_hotels (id, event_id, hotel_id, capacity) select pg_temp.u(86), pg_temp.u(11), id, 10 from hotels where name like '%Алфа%';
insert into rooms (id, event_hotel_id, label, capacity) values (pg_temp.u(87), pg_temp.u(85), '101', 2), (pg_temp.u(88), pg_temp.u(86), '201', 2);
insert into travel_groups (id, event_id, school_id, owner_registration_id, name) values
  (pg_temp.u(80), pg_temp.u(10), (select id from pick where rn = 1), pg_temp.u(73), 'TG school 1');
insert into travel_group_overrides (id, registration_id, travel_group_id, assigned_by) values (pg_temp.u(81), pg_temp.u(70), pg_temp.u(80), 'logto-staff-1');
insert into placement_runs (id, event_id, params) values (pg_temp.u(82), pg_temp.u(10), jsonb_build_object('registration', pg_temp.u(70)));
insert into group_placements (id, event_id, travel_group_id, event_hotel_id, run_id) values (pg_temp.u(83), pg_temp.u(10), pg_temp.u(80), pg_temp.u(85), pg_temp.u(82));
insert into room_assignments (id, room_id, registration_id) values (pg_temp.u(84), pg_temp.u(87), pg_temp.u(70));
insert into buses (id, event_id, name, transportation_type, escort_subjects) values
  (pg_temp.u(90), pg_temp.u(10), 'Bus 1', 'organized_sofia', '["logto-escort-1"]');
insert into bus_assignments (id, event_id, registration_id, bus_id, run_id) values (pg_temp.u(91), pg_temp.u(10), pg_temp.u(72), pg_temp.u(90), pg_temp.u(82));
insert into transport_option_groups (id, event_id, transportation_type, label) values (pg_temp.u(95), pg_temp.u(10), 'organized_sofia', 'Stop');
insert into participant_logistics (id, event_id, registration_id) values (pg_temp.u(92), pg_temp.u(10), pg_temp.u(70));
insert into participant_payments (id, event_id, registration_id, recorded_by) values (pg_temp.u(93), pg_temp.u(10), pg_temp.u(70), 'logto-staff-1');

-- schedule (+ composite-key owners) and team (composite key, no id)
insert into schedules (id, event_id) values (pg_temp.u(110), pg_temp.u(10)), (pg_temp.u(111), pg_temp.u(11));
insert into schedule_locations (id, schedule_id, name) values (pg_temp.u(112), pg_temp.u(110), 'Hall');
insert into schedule_entries (id, schedule_id, date, title, location_id) values (pg_temp.u(113), pg_temp.u(110), '2026-05-01', 'Opening', pg_temp.u(112));
insert into schedule_entry_changes (id, entry_id, actor_subject, action, changes) values
  (pg_temp.u(114), pg_temp.u(113), 'logto-staff-1', 'created', jsonb_build_array(jsonb_build_object('field', 'location', 'to', pg_temp.u(112))));
insert into schedule_entry_owners (entry_id, owner_subject, task) values (pg_temp.u(113), 'logto-staff-1', 'host');
insert into event_team_members (event_id, member_subject, added_by) values (pg_temp.u(10), 'logto-staff-1', 'logto-admin-1'), (pg_temp.u(11), 'logto-staff-2', 'logto-admin-1');

-- audit (no FK to events/registrations)
insert into audit_log (id, event_id, registration_id, actor_subject, actor_kind, method, route, params, body, status) values
  (pg_temp.u(120), pg_temp.u(10), pg_temp.u(70), 'logto-staff-1', 'user', 'PATCH',
   '/api/events/' || pg_temp.u(10) || '/registrations/' || pg_temp.u(70),
   jsonb_build_object('eventId', pg_temp.u(10), 'id', pg_temp.u(70)), jsonb_build_object('categoryId', pg_temp.u(21)), 200),
  (pg_temp.u(121), pg_temp.u(11), pg_temp.u(74), 'logto-staff-2', 'user', 'PATCH', '/x', '{}', null, 200);
