---
status: in-progress
blocked-by: [04, 05, 06, 07, 08, 09]
---

# Docs sweep and rollout

## Goal

Finish the docs and run the switch.

## Scope

- `backend/docs/architecture.md` (every section naming `manage:*`), the
  `requireScopes("manage:events")` example in `CLAUDE.md`, the drift found by
  the legacy parity research (`frontend/src/application/me.ts` comment,
  `logto-setup.md` desk-write list).
- Mark `permissions-plan.md` as done.
- Plan §7 rollout checklist in Logto, incl. M2M consumers switching to
  `service:*`.

## Done when

- `grep` finds no old permission name outside history/changelog text.

## Progress

Docs sweep done: the living docs use the new names; the older design notes
(`accommodation-frontend-spec.md`, `accommodation-phase0.md`,
`scoring-frontend-followup.md`) carry a "historical permission names" banner;
the plan is marked implemented. Remaining is the switch itself, done by hand in
Logto: the steps are in `backend/docs/logto-setup.md`, "Switching an
environment from the old scopes".
