# The Event team is a list, not access; choosing an escort grants the escort role

Schedule Owners, bus escorts and jurors used to be picked from everyone whose
Logto roles grant a permission (any Staff permission, `logistics:boarding`,
`scoring:jury`), across all events. The pickers listed people who had nothing
to do with the event, and nobody could see in one place who works on it. We
decided that each event has an **Event team**: a list of accounts that the
Organizer (`events:admin`) adds by hand. Owners and escorts are chosen only
from it. Jurors are not part of it and are still assigned per category.

Being on the team grants nothing. Permissions stay global Logto roles (ADR
0001). The team page shows which of our roles each member holds (User roles
that carry a permission of our API resource) and marks members with none.
Owners who are not Staff are marked „няма достъп до Програмата“, and nothing
is granted to them.

The one exception is escorts. When a Team member is chosen for a coach and
does not yet hold the „Придружител автобус“ role, saving the coach gives it to
them through the Logto Management API, after a confirmation. This happens
even if they already have `logistics:admin`. The role is never taken away
automatically: roles are global and may still be needed for another event.

## Considered Options

- **Per-event permissions (the team decides access):** a member could work
  only on their events. Rejected for now. It would move authorization out of
  Logto's global roles into the service and touch every route, and the need
  is a list of who works on the event, not tighter access.
- **Auto-filling the team from existing Owners and escorts:** rejected. Every
  team starts empty or is copied on purpose from another event.
- **Granting a role to Owners too:** rejected. It would need a new read-only
  permission for people, which ADR 0001 rules out.

## Consequences

- The service now writes user roles in Logto, not only profiles, and a module
  admin (`logistics:admin`) can cause one specific role to be given. The grant
  is recorded in the event's history.
- A new role takes effect only after the person signs out and in again.
- Owners and escorts chosen before the team existed stay. They are marked
  „не е в екипа“, and the server refuses new ones who are not members.
- A member cannot be removed while they are an Owner or an escort in the event.
- Later the team page also lets the Organizer give and take a member's roles
  by hand (only roles whose permissions they hold or administer). This is an
  explicit edit, not a consequence of being on the team, so the team still
  grants nothing.
