---
status: done
blocked-by: [01, 02, 03]
---

# Scoring module

## Goal

Move scoring into `/scoring/:eventSlug/…`.

## Scope

- Plan §4 Scoring table (jury-scoped results, `/ws/scoring`, certificate write
  endpoint, turn-in) and the "Scoring pages" table in §5.
- Remove the admin scoring tabs and the turn-in event dropdown.

## Done when

- A juror gets results only for assigned categories and scores only while the
  event runs.
