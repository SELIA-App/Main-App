---
status: done
blocked-by: [01]
---

# One participant list with field groups

## Goal

Serve `GET /events/:eventId/participants` as the one participant list whose
fields follow the caller's permissions.

## Scope

- Plan §4a (groups, rows, cancelled rows for `events:admin` only), §4 rows that
  fold into it (`/accommodation/participants`, `/turn-ins` removed).
- Server-side rank/laureate for the Certificates group.
- Hook for the coach scoping of `logistics:boarding` (filled in by task 08).
- Frontend: every screen reads this list.

## Done when

- Each permission in §4a gets exactly its groups (tests per permission).
- The removed endpoints are gone from routes, OpenAPI and the SPA.
