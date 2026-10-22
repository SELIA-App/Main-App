# Build tasks: permissions redesign

The work that implements [permissions-plan.md](../../../backend/docs/permissions-plan.md),
sliced on the wayfinder map's last ticket
([How is the implementation sliced into build tickets?](../../wayfinder/permissions-redesign/tickets/08-slice-build-tickets.md)).
The plan holds every decision; a task only says which part of it to build.

- All tasks land on `chore/organizing-modules` (local commits, never pushed) and
  ship **together**, by hand, between events (plan §7). There is no transition
  period with old and new permission names side by side.
- Tasks are sliced by module, end to end: backend + frontend + the docs for the
  routes they touch (CLAUDE.md "Documentation must stay in sync").
- From the unmerged `feat/mobile-bus-boarding` branch only three parts are
  carried over, renamed to the new permissions: desk registration + account
  lookup, the legacy look of the `/accommodation` screens, and the
  parent-details dialog (as a form edit). Substitutions and the certificates
  move stay on that branch.

Frontmatter: `status` (`open` | `in-progress` | `done`), `blocked-by` (task
ids). A task is ready when everything it is blocked by is done.

Every task is done when: tests pass, `bun run gen:api-types` is re-run if a
route changed, and the docs for what it changed are updated.
