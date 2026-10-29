# The Schedule is a core module, edited live, without versions

The event programme used to live in a separate app, the Програматор (Go,
its own database, one shared admin password). It passes the satellite test in
[architecture.md](../../backend/docs/architecture.md): it owns its data, reads
little from the core and tolerates lag. We built it as a module anyway. Most of
what it needs is already here: Logto users as Owners, participation roles as
Audiences, the event's dates, the audit log and the backoffice and Portal
shells. As a satellite it would have needed its own login, an M2M client and a
copy of the event. The Portal view also follows the reader's registration, and
a satellite cannot do that without reading registrations on every request.

We also dropped the Програматор's working copy, numbered versions and
publishing. An edit is live the moment it is saved. The only gates are the
Schedule's `visible` flag and Hidden entries. "New" and "changed" marks come
from per-entry timestamps, and a deleted entry stays visible as Withdrawn
until its date has passed. The team keeps one version of the programme per
contest. Rolling back to an earlier version was never used, and publishing
added a step between the edit and the parents who need it.

## Considered Options

- **Keep the Програматор as a satellite behind Logto:** less to build now.
  Rejected because two systems would serve one event, and the Portal could not
  show each person the view that matches their registration.
- **Port the versions and publishing as they were:** a faithful port, but it
  keeps machinery the team does not want and makes "new/changed" depend on the
  difference between two versions.

## Consequences

- Nothing protects a half-finished edit except hiding the entry first. Work
  that is being prepared for later starts hidden, and copying from another
  event creates hidden entries.
- Marks are computed from `shownAt`/`changedAt` on the entry, not from a diff.
  Only fields that people see move them.
