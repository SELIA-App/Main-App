#!/usr/bin/env bash
# End-to-end test for scripts/copy-event.mjs on two THROWAWAY Postgres
# containers (data on tmpfs, removed at the end). It never reads any .env file
# and never connects to anything but those containers.
#
# Needs: docker, node, and the `postgres` package resolvable from Node (the
# backend's dependency) -- set NODE_PATH to a node_modules that has it.
# Migrations are applied with the repo's own runner through bun in Docker:
#   BUN_RUN="<command that runs bun in backend/ with DATABASE_URL in env>"
# By default this uses the oven/bun image with the repo mounted read-only-ish.
#
#   NODE_PATH=/path/to/node_modules scripts/copy-event-test.sh
set -u
REPO="$(cd "$(dirname "$0")/.." && pwd)"
A=copyevt-t-a; B=copyevt-t-b; PA=55441; PB=55442
PASS=0; FAILN=0
ok()   { PASS=$((PASS+1)); echo "  ok   $*"; }
bad()  { FAILN=$((FAILN+1)); echo "  FAIL $*"; }
check() { # check "desc" expected actual
  if [ "$2" = "$3" ]; then ok "$1 ($3)"; else bad "$1: expected [$2] got [$3]"; fi
}
cleanup() { docker rm -f "$A" "$B" >/dev/null 2>&1; }
trap cleanup EXIT
cleanup

docker run -d --name "$A" --tmpfs /var/lib/postgresql/data -e POSTGRES_PASSWORD=pw -e POSTGRES_DB=src -p 127.0.0.1:$PA:5432 postgres:17-alpine >/dev/null
docker run -d --name "$B" --tmpfs /var/lib/postgresql/data -e POSTGRES_PASSWORD=pw -e POSTGRES_DB=tgt -p 127.0.0.1:$PB:5432 postgres:17-alpine >/dev/null
for c in $A $B; do until docker exec $c pg_isready -U postgres >/dev/null 2>&1; do sleep 1; done; done
sleep 2

pa() { docker exec -i $A psql -U postgres -v ON_ERROR_STOP=1 -At "$@"; }
pb() { docker exec -i $B psql -U postgres -v ON_ERROR_STOP=1 -At "$@"; }
migrate() { # port db
  docker run --rm -e DATABASE_URL="postgres://postgres:pw@host.docker.internal:$1/$2" \
    -v "$REPO":/repo -v "${NM_BACKEND:-/tmp/bun-docker/nm-backend}":/repo/backend/node_modules \
    -v "${BUN_CACHE:-/tmp/bun-docker/cache}":/root/.bun/install/cache -w /repo/backend \
    oven/bun:1.3.11 bun run src/infrastructure/db/migrate.ts >/dev/null
}
URL() { echo "postgres://postgres:pw@127.0.0.1:$1/$2"; }
run() { # args after url pair
  SOURCE_DATABASE_URL=$(URL $PA src) TARGET_DATABASE_URL=$(URL $PB "$TGT") node "$REPO/scripts/copy-event.mjs" "$@"
}
fp() { # fingerprint of every table + sequences of db in container X
  local x=$1 db=$2
  docker exec $x psql -U postgres $db -Atc "select sequencename, last_value from pg_sequences where schemaname='public' order by 1"
  for t in $(docker exec $x psql -U postgres $db -Atc "select table_name from information_schema.tables where table_schema='public' and table_type='BASE TABLE' order by 1"); do
    docker exec $x psql -U postgres $db -Atc "select '$t', count(*), md5(coalesce(string_agg(to_jsonb(x)::text,'' order by to_jsonb(x)::text),'')) from $t x"
  done
}

echo "== set up: migrate source and target, seed"
migrate $PA src; migrate $PB tgt
pb postgres -c "create database tgt_empty template tgt" -c "create database tgt_old template tgt" -c "create database tgt_prod_x template tgt" >/dev/null
pa src < "$REPO/scripts/copy-event.test-seed.sql" >/dev/null
# target: same event type name under a DIFFERENT id (+ its template category), a person with another code, a code clash
pb tgt >/dev/null <<'EOF'
insert into event_types (id,name) values ('b0000000-0000-0000-0000-000000000001','IT');
insert into categories (id,event_type_id,name,slug) values ('b0000000-0000-0000-0000-000000000020','b0000000-0000-0000-0000-000000000001','Template','template');
insert into participants (logto_subject, code) values ('logto-s2','10222'),('logto-zzz','10003');
insert into events (name,short_name,slug) values ('Staging own','ST','selia-2026');
EOF
pb postgres -c "create database tgt_trig template tgt" >/dev/null
pb tgt_trig -c "create function boom() returns trigger language plpgsql as \$\$ begin raise exception 'induced failure'; end \$\$" -c "create trigger t before insert on scores for each row execute function boom()" >/dev/null
# tgt_old: pretend the target lacks the latest migration
pb tgt_old -c "delete from drizzle.__drizzle_migrations where id = (select max(id) from drizzle.__drizzle_migrations)" >/dev/null

TGT=tgt
SRC_EVENT=a0000000-0000-0000-0000-000000000010

echo "== refusals"
TGT=tgt; out=$(SOURCE_DATABASE_URL=$(URL $PA src) TARGET_DATABASE_URL=$(URL $PA src) node "$REPO/scripts/copy-event.mjs" --event selia-2026 2>&1); rc=$?
check "same server+database refused" 3 $rc
out=$(SOURCE_DATABASE_URL=$(URL $PB tgt) TARGET_DATABASE_URL="postgres://postgres:pw@localhost:$PB/tgt" node "$REPO/scripts/copy-event.mjs" --event selia-2026 2>&1); rc=$?
check "same database under another host name refused" 3 $rc
TGT=tgt_prod_x; out=$(run --event selia-2026 --apply 2>&1); rc=$?
check "apply on a database named *prod* refused" 3 $rc
echo "$out" | grep -q "pw@" && bad "password printed" || ok "no password in output"
TGT=tgt_old; out=$(run --event selia-2026 2>&1); rc=$?
check "migration difference refused" 3 $rc
echo "$out" | grep -E "only in (source|target)"
TGT=tgt_empty; out=$(run --event selia-2026 2>&1); rc=$?
check "missing shared rows (event type / template) refused" 3 $rc
echo "$out" | grep -E "^  - " | head -5
TGT=tgt; out=$(run --event selia-2026 2>&1); rc=$?
check "code clash refused without the flag" 3 $rc
echo "$out" | grep -E "^  - "

echo "== dry run changes nothing"
fp $B tgt > /tmp/copyevt-fp-b-before; fp $A src > /tmp/copyevt-fp-a-before
TGT=tgt; out=$(run --event selia-2026 --reassign-clashing-codes 2>&1); rc=$?
check "dry run exit code" 0 $rc
fp $B tgt | diff -q /tmp/copyevt-fp-b-before - >/dev/null && ok "target identical after dry run" || bad "target changed by dry run"
fp $A src | diff -q /tmp/copyevt-fp-a-before - >/dev/null && ok "source identical after dry run" || bad "source changed"

echo "== rollback on induced failure"
fp $B tgt_trig > /tmp/copyevt-fp-t-before
TGT=tgt_trig; out=$(run --event selia-2026 --reassign-clashing-codes --apply 2>&1); rc=$?
check "failure exit code" 1 $rc
echo "$out" | grep -E "FAILED"
# (a rolled-back insert still consumes audit_log.seq: sequences are not transactional in Postgres)
fp $B tgt_trig | grep -E '\|.*\|' | diff <(grep -E '\|.*\|' /tmp/copyevt-fp-t-before) - && ok "no rows written after rollback (every table identical)" || bad "rollback left data"

echo "== apply"
TGT=tgt; out=$(run --event selia-2026 --reassign-clashing-codes --apply 2>&1); rc=$?
check "apply exit code" 0 $rc
fp $A src | diff -q /tmp/copyevt-fp-a-before - >/dev/null && ok "source identical after apply" || bad "source changed by apply"
NEW=$(pb tgt -c "select id from events where slug like 'selia-2026-copy-%' order by created_at limit 1")
echo "  new event $NEW"
check "unrelated event not copied" 0 "$(pb tgt -c "select count(*) from events where name like 'Other%'")"
check "events on target (own + copy)" 2 "$(pb tgt -c "select count(*) from events")"
check "copy name marks it as a copy" 1 "$(pb tgt -c "select count(*) from events where id='$NEW' and name like 'SELIA 2026 (copy %)'")"
for spec in registrations:event_id categories:event_id phases:event_id buses:event_id participant_groups:event_id travel_groups:event_id event_hotels:event_id audit_log:event_id event_team_members:event_id transport_option_groups:event_id schedules:event_id participant_logistics:event_id participant_payments:event_id placement_runs:event_id bus_assignments:event_id group_placements:event_id jury_assignments:event_id event_scoring_configs:event_id criteria:event_id; do
  t=${spec%%:*}; c=${spec##*:}
  check "rows $t" "$(pa src -c "select count(*) from $t where $c='$SRC_EVENT'")" "$(pb tgt -c "select count(*) from $t where $c='$NEW'")"
done
JOIN() { echo "from $1 x join $2 on $3"; }
check "rows participations" "$(pa src -c "select count(*) from participations x join registrations r on r.id=x.registration_id where r.event_id='$SRC_EVENT'")" "$(pb tgt -c "select count(*) from participations x join registrations r on r.id=x.registration_id where r.event_id='$NEW'")"
check "rows scores" "$(pa src -c "select count(*) from scores x join registrations r on r.id=x.registration_id where r.event_id='$SRC_EVENT'")" "$(pb tgt -c "select count(*) from scores x join registrations r on r.id=x.registration_id where r.event_id='$NEW'")"
check "rows rooms" "$(pa src -c "select count(*) from rooms x join event_hotels h on h.id=x.event_hotel_id where h.event_id='$SRC_EVENT'")" "$(pb tgt -c "select count(*) from rooms x join event_hotels h on h.id=x.event_hotel_id where h.event_id='$NEW'")"
check "rows schedule_entry_owners" 1 "$(pb tgt -c "select count(*) from schedule_entry_owners o join schedule_entries e on e.id=o.entry_id join schedules s on s.id=e.schedule_id where s.event_id='$NEW'")"
check "rows schedule_entry_changes" 1 "$(pb tgt -c "select count(*) from schedule_entry_changes o join schedule_entries e on e.id=o.entry_id join schedules s on s.id=e.schedule_id where s.event_id='$NEW'")"
check "rows room_assignments" 1 "$(pb tgt -c "select count(*) from room_assignments x join registrations r on r.id=x.registration_id where r.event_id='$NEW'")"
check "rows travel_group_overrides" 1 "$(pb tgt -c "select count(*) from travel_group_overrides x join registrations r on r.id=x.registration_id where r.event_id='$NEW'")"
check "rows category_labels" 1 "$(pb tgt -c "select count(*) from category_labels x join categories c on c.id=x.category_id where c.event_id='$NEW'")"
check "rows subcategories" 1 "$(pb tgt -c "select count(*) from subcategories x join categories c on c.id=x.category_id where c.event_id='$NEW'")"

echo "== ids"
leaks=0
for t in $(pb tgt -c "select table_name from information_schema.tables where table_schema='public' and table_type='BASE TABLE'"); do
  n=$(pb tgt -c "select count(*) from $t x where to_jsonb(x)::text like '%a0000000-0000-0000-0000%'")
  [ "$n" != 0 ] && { echo "  LEAK $t $n"; leaks=$((leaks+1)); }
done
check "no source (a000...) id appears anywhere on the target" 0 $leaks
SRC_SCHOOLS=$(pa src -c "select id from schools where instid is not null order by instid limit 2" | tr '\n' ',' | sed 's/,$//')
leak2=$(pb tgt -c "select count(*) from registrations where school_id::text = any(string_to_array('$SRC_SCHOOLS', ','))")
check "no source school id used by the copy (re-pointed by instid)" 0 "$leak2"
check "copied schools = same instid as source" "$(pa src -c "select string_agg(s.instid::text, ',' order by r.logto_subject) from registrations r join schools s on s.id=r.school_id where r.event_id='$SRC_EVENT'")" "$(pb tgt -c "select string_agg(s.instid::text, ',' order by r.logto_subject) from registrations r join schools s on s.id=r.school_id where r.event_id='$NEW'")"
check "hotel kept by name" "Хотел „Алфа“" "$(pb tgt -c "select h.name from event_hotels e join hotels h on h.id=e.hotel_id where e.event_id='$NEW'")"
check "schools/hotels/event_types not copied" "$(pb tgt_empty -c "select (select count(*) from schools)||','||(select count(*) from hotels)||',0'")" "$(pb tgt -c "select (select count(*) from schools)||','||(select count(*) from hotels)||','||(select count(*)-1 from event_types)")"
check "event type re-pointed to the target's own 'IT'" b0000000-0000-0000-0000-000000000001 "$(pb tgt -c "select event_type_id from events where id='$NEW'")"
check "template category re-pointed (participation of teacher)" b0000000-0000-0000-0000-000000000020 "$(pb tgt -c "select p.category_id from participations p join registrations r on r.id=p.registration_id where r.event_id='$NEW' and r.logto_subject='logto-t4'")"
check "template category not duplicated" 1 "$(pb tgt -c "select count(*) from categories where event_id is null and slug='template'")"

echo "== logto ids unchanged, no permissions copied"
check "logto subjects of registrations" "$(pa src -c "select string_agg(logto_subject||'/'||coalesce(guardian_subject,'-')||'/'||coalesce(cancelled_by_subject,'-'), ',' order by code) from registrations where event_id='$SRC_EVENT'")" "$(pb tgt -c "select string_agg(logto_subject||'/'||coalesce(guardian_subject,'-')||'/'||coalesce(cancelled_by_subject,'-'), ',' order by logto_subject) from registrations where event_id='$NEW'")"
check "jury / bus escort subjects" "logto-jury-1,[\"logto-escort-1\"]" "$(pb tgt -c "select (select jury_subject from jury_assignments where event_id='$NEW')||','||(select escort_subjects::text from buses where event_id='$NEW')")"

echo "== embedded references"
REG_SUB=$(pb tgt -c "select id from registrations where event_id='$NEW' and logto_subject='logto-s3'")
BUS=$(pb tgt -c "select id from buses where event_id='$NEW'")
TG=$(pb tgt -c "select id from travel_groups where event_id='$NEW'")
check "cancellation_reason remapped" "[ref:$REG_SUB;bus:$BUS|Bus 1;group:$TG|Group 1]" "$(pb tgt -c "select cancellation_reason from registrations where event_id='$NEW' and status='cancelled_by_admin'")"
TOG=$(pb tgt -c "select id from transport_option_groups where event_id='$NEW'")
check "transportation_options key remapped" "$TOG" "$(pb tgt -c "select jsonb_object_keys(transportation_options) from registrations where event_id='$NEW' and transportation_options is not null")"
check "audit route/params remapped" "/api/events/$NEW/registrations/$(pb tgt -c "select id from registrations where event_id='$NEW' and logto_subject='logto-s1'"),$NEW" "$(pb tgt -c "select a.route||','||(a.params->>'eventId') from audit_log a where a.event_id='$NEW'")"
check "cycle columns restored" "true,true" "$(pb tgt -c "select (current_scoring_phase_id is not null)||','||((select requires_category_id is not null from categories where event_id='$NEW' and slug='robots')) from events where id='$NEW'")"

echo "== foreign keys valid / codes"
check "FK violations (all constraints validated)" 0 "$(pb tgt -c "select count(*) from pg_constraint where contype='f' and not convalidated")"
check "no orphan soft refs in audit_log" 0 "$(pb tgt -c "select count(*) from audit_log a where a.event_id is not null and not exists (select 1 from events e where e.id=a.event_id)")"
check "participant codes: existing person untouched" 10222 "$(pb tgt -c "select code from participants where logto_subject='logto-s2'")"
check "registration code follows participants.code (all copied)" 0 "$(pb tgt -c "select count(*) from registrations r join participants p on p.logto_subject=r.logto_subject where r.event_id='$NEW' and r.code <> p.code")"
check "clashing person got a fresh code, other person untouched" "10003" "$(pb tgt -c "select code from participants where logto_subject='logto-zzz'")"
check "participants total (zzz, s2 + s1, s3, t4)" 5 "$(pb tgt -c "select count(*) from participants")"
check "outsider (other event) not copied" 0 "$(pb tgt -c "select count(*) from participants where logto_subject='logto-o5'")"

echo "== applying twice"
fp $B tgt > /tmp/copyevt-fp-b-mid
out=$(run --event selia-2026 --reassign-clashing-codes --apply 2>&1); rc=$?
check "second apply exit code" 0 $rc
check "two separate copies" 2 "$(pb tgt -c "select count(*) from events where slug like 'selia-2026-copy-%'")"
check "second copy has own ids" 2 "$(pb tgt -c "select count(distinct id) from registrations where logto_subject='logto-s1'")"
check "participants not duplicated" 5 "$(pb tgt -c "select count(*) from participants")"
out=$(run --event selia-2026 --new-slug selia-2026 --apply 2>&1); rc=$?
check "taken --new-slug refused" 3 $rc
out=$(run --event selia-2026 --new-slug my-copy 2>&1); rc=$?
check "explicit --new-slug dry run" 0 $rc

echo
echo "passed $PASS, failed $FAILN"
[ "$FAILN" = 0 ]
