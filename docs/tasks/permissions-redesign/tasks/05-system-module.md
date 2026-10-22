---
status: open
blocked-by: [01, 03]
---

# System module and global history

## Goal

Move event-independent setup to `/system` and add the global history.

## Scope

- Plan §2 `system:admin`; §5 `/admin` row (schools, event types, hotel catalog,
  empty accounts).
- Plan §4 `GET /audit-log` row: "no event" filter, module filter, event name
  and server-resolved object display name per entry; `events:admin` only with
  an `eventId` filter.
- Plan §5 `/system/history` row. Reference: prototype branch
  `prototype/global-history`, variant A.

## Done when

- Every kind of audited object resolves to a display name (tests per kind).
