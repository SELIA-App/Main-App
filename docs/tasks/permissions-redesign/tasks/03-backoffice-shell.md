---
status: open
blocked-by: [01]
---

# Backoffice shell: dashboard, rail, shared event picker

## Goal

Build the frame every module sits in.

## Scope

- Plan §5 rows "Backoffice entry" and "Event choice": `/` dashboard of module
  cards; one module → straight in; module rail for 2+ modules (not in
  `/accommodation`); shared, remembered event picker atop each module's side
  menu; `/<module>/:eventSlug/…` routes; `GET /admin/events` for any backoffice
  permission (jurors: assigned events only).
- Reference: prototype branch `prototype/module-picker`.

## Done when

- Switching module keeps the slug; a remembered event that is no longer
  allowed falls back to the picker.
