# Roles are given from the backoffice

Our roles (Logto User roles carrying a permission of our API resource) used to
be given in the Logto Console, apart from two automatic grants: the bus escort's
role when a Team member is chosen for a coach, and the juror's role for an
account made from „Оценяване → Жури“ (ADR 0009). The Organizers had to ask the
one person with Console access, and nobody could see in the backoffice who holds
which role. We decided that the backoffice gives and takes our roles directly,
in two places:

- **„Система → Потребители с роли“** (`system:admin`): everyone holding a role
  of ours, a search over all accounts to give a role to someone without one,
  and making a sign-in account for someone with none. Here **every** role of
  ours may be given or taken, „Организатор (изтриване)“ included: only the
  Organizers hold `system:admin`.
- **The pencil on a Team member's row** (`events:admin`): only the roles whose
  every permission the caller holds, or that are functions of a module they
  administer (`<module>:admin`); `events:delete` and `service:*` only their
  holders pass on (`canGrantPermission`).

Nobody changes their own roles in either place, so an Organizer cannot lock
themselves out by mistake. A change names each role by id and name
(`{ add, remove }`), so the request kept in the history says what was given and
taken without a lookup.

## Considered Options

- **Keep roles in the Logto Console:** rejected. It keeps one person as a
  bottleneck, and the backoffice already shows the roles.
- **Set the whole list of roles in one request:** rejected. The history would
  show only the end state, not what changed.
- **Let an Organizer edit their own roles:** rejected. Removing „Организатор“
  from oneself cannot be undone without someone else.

## Consequences

- The service writes and deletes user roles in Logto
  (`POST /api/users/:id/roles`, `DELETE /api/users/:id/roles/:roleId`).
- Roles stay global: a change applies in every event and takes effect at the
  person's next sign-in.
- Being on an Event team still grants nothing (ADR 0009); giving a role from
  the team page is an explicit edit.
