---
status: done
blocked-by: [01, 02, 03, 06]
---

# Logistics module and coach escorts

## Goal

Build `/logistics/:slug`.

## Scope

- Plan §5 "Logistics pages": Автобуси (with escorts), Разпределение (by hand,
  link to the placement run), Качване в автобус, В автобуса; no ДЕЙСТВИЯ column.
- New escorts per coach (`PUT …/buses/:busId/escorts`; one coach per escort
  per event) and server-side scoping of the list, boarding and on-the-bus
  payment to the escort's coach.
- Reference: prototype branch `prototype/logistics-screens`, variant A.

## Done when

- An escort sees and writes only their coach's passengers (403 otherwise); an
  escort without a coach sees the "not assigned" message.
