---
status: open
blocked-by: [01, 02]
---

# Three payment fields with per-field rights

## Goal

Split transport payment back into "paid in advance" and "paid on the bus".

## Scope

- Plan §4 `PATCH …/payment` row: accommodation, transport in advance, transport
  on the bus; per-field 403.
- Migration from today's single `transportStatus`.
- §4a Travel group gets both transport fields; export shows both.

## Done when

- An escort writing accommodation payment or in-advance transport gets 403; a
  desk writing on-the-bus payment gets 403.
