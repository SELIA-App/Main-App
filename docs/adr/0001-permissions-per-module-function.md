# Permissions are named `<module>:<function>`, with no read-only roles for people

The first scopes (`manage:events`, `manage:accommodation`, `manage:registrations`,
…) each grew to cover unrelated work, so one grant gave access to far more than a
person's job. We decided that every Logto permission belongs to exactly one
backoffice module and names one job in it (`scoring:jury`, `accommodation:rooms`);
`<module>:admin` is the whole module and implies nothing in other modules. People
never get read-only permissions: a module that needs participant data serves it
through its own projection endpoint, so holding any function in a module is enough
to see what that module shows (how is now
[ADR 0002](0002-one-participant-list-with-field-groups.md)). Read permissions exist only for machines, under
`service:*`.

## Considered Options

- **`<module>:read` / `<module>:write`** — too coarse: reception, the registry and
  the bus escort would all be the same "write".
- **A baseline `read:registrations` for all staff** — rejected: it would hand every
  desk the full participant record, and it is a role no one actually has as a job.
- **A single admin permission (then `admin:admin`) as a superuser that passes every check** — rejected: it recreates
  the one-permission-does-everything problem; the Logto *Organizer* role bundles the
  module admins instead.

## Consequences

- ~~Each new module screen that lists participants needs its own projection endpoint,
  not a shared participant endpoint.~~ Superseded by
  [ADR 0002](0002-one-participant-list-with-field-groups.md): one participant
  list whose field groups depend on the caller's permissions.
- Write endpoints are split by purpose (form, status, arrival, certificate) so each
  can carry its own permission set.

## Update — 2026-10-21

The original Admin module was split into **Events** (`events:admin`,
`events:delete`) and **System** (`system:admin`) so that event-independent setup
has its own module; see the wayfinder ticket
[Split Admin into a global module and an event-admin module?](../wayfinder/permissions-redesign/tickets/01-split-admin-module.md).
