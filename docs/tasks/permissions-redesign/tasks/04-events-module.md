---
status: done
blocked-by: [01, 02, 03]
---

# Events module

## Goal

Move event work to `/events/:slug/*`.

## Scope

- Plan §5 `/admin/events/:slug/*` row (overview, participants, categories,
  transport options, statistics, export, history, settings); admission page
  removed.
- `PATCH /registrations/:id/status` split out; `attended` derived.
- Plan §6 arrival merge migration.
- Export field groups "Настаняване" and "Логистика" and presets "All data" and
  "Транспорт" (plan §5 Export row).
- Per-event history gains Module and Object columns (shared component with
  task 05).

## Done when

- Migration is idempotent and backfills `arrivedAt` from `attended`.
- `/admin/events/...` links redirect or are gone.
