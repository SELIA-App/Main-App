# One participant list whose fields depend on the caller's permissions

ADR 0001 gave each module its own participant projection. Working out the
columns showed that this splits one list into many near-identical endpoints,
and that a person holding several permissions (say `events:admin` and
`logistics:boarding`) would have to switch screens to see data they are already
allowed to see. We decided instead that there is **one**
`GET /events/:eventId/participants`, and that each permission unlocks named
**field groups** in it; the response is the union of the groups of every
permission the caller holds. Screens show what they need from it.

This supersedes the "own projection endpoint per module" part of ADR 0001; the
rest of ADR 0001 (permission naming, no read-only roles for people) stands.

## Considered Options

- **A projection per module** (ADR 0001) — rejected: duplicated endpoints, and
  a multi-permission user would see less on one screen than they may see.
- **One endpoint returning everything to every desk** (today's accommodation
  projection) — rejected: a bus escort or the certificates desk would receive
  e-mails, birthdates and invoice data they never had in the previous system.

## Consequences

- The field-group table in `backend/docs/permissions-plan.md` §4a is the
  contract; adding a field means choosing its group.
- The response shape varies per caller: groups a caller lacks are absent, so
  clients must treat them as optional.
- Searching covers only shown columns; no field is sent just to be searchable.
