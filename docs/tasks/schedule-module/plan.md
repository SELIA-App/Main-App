# Schedule module: plan

**Status:** built (steps 1–5) on `feat/programator-module`, plus the changes under
"Added after the plan" below. The current behaviour is described in
`backend/docs/architecture.md` ("The Schedule module"); where this plan differs,
that doc wins.

The Програматор (`../selia-programator`) is rebuilt as a module of this
service. Staff edit it in the backoffice; participants, teachers, parents and
chaperones read it in the Portal. The terms are defined in
[GLOSSARY.md](../../../GLOSSARY.md) under "Schedule". The two biggest decisions
are in [ADR 0004](../../adr/0004-schedule-is-a-core-module-without-versions.md).
No data is migrated: the old deployment holds nothing.

## What it is

- **One Schedule per event**, created lazily the first time someone opens it.
  It cannot be deleted on its own; it goes when the event goes.
- **Period:** from `registrationOpensAt` (or `startsAt` if that is null) to
  `endsAt + 7 days`. A date with no entries the reader can see is not shown.
- **Day labels:** a date from `startsAt` to `endsAt` is "Ден 1…N" and the day
  before `startsAt` is "Ден 0". Every other date shows only the weekday and
  the date. An entry whose date falls outside the period (the event's dates
  moved) is kept and marked "извън периода" in the editor. Only Staff see such
  entries; jurors and the Portal never do.
- **Visible flag:** while it is off, the Portal and the jury see nothing, and
  Staff still see everything.
- **Timeline lock:** a shared on/off that stops drag-moves in the timeline.
- **Edits are live.** There is no working copy and no publishing.

## Schedule entry

| Field | Rules | Who sees it |
|---|---|---|
| date | `date`, required | everyone |
| start, end | wall-clock `HH:MM`, optional, end after start, never across midnight; untimed entries go first in the day | everyone |
| title | 1–300 chars | everyone |
| location | optional, one of the Schedule's Locations (no free text) | everyone |
| audiences | any of `students, teachers, parents, chaperones, jury, staff`; empty = everyone | everyone |
| description | ≤ 4000 chars | everyone |
| links | ≤ 20, `http`/`https` only | everyone |
| notes | ≤ 4000 chars | Staff |
| owners | Logto subjects of Staff, each with a task (≤ 500 chars) | Staff |
| hidden | bool | Staff (marked) |

The Bulgarian labels are Ученици, Учители, Родители, Придружители, Жури and Екип.

**Marks.** The "show" and "change" timestamps change only when something people
can see changes. All times are compared in Europe/Sofia.

- `shownAt` is set to now when an entry is created visible or when a hidden
  entry is shown.
- `changedAt` is set to now when a visible field changes while the entry is
  visible. Changes to notes, owners and tasks, and edits made while the entry
  is hidden, do not move it.
- The mark is **"ново"** if `changedAt = shownAt` and **"променено"**
  otherwise.
- A mark is shown for 2 hours after `changedAt`.
- Grace period: a change within 10 minutes of `shownAt` sets both timestamps
  again, so the entry stays "ново".

**Withdrawn.** Deleting an entry sets `withdrawnAt`. Everyone who could see the
entry then sees it struck through as "отпада" until its date has passed. In the
editor, "върни" clears `withdrawnAt`, and "махни окончателно" deletes the row.

**Optimistic locking.** Every write to an entry carries the `updatedAt` the
client last saw. If the entry has changed since, the write is refused with a 409
`ScheduleEntryConflictError`: "Записът е променен от друг, отвори го наново".

## Who sees what

| Reader | Where | Sees |
|---|---|---|
| **Staff** (any backoffice permission other than only `scoring:jury`) | backoffice | everything, including hidden (marked), withdrawn, notes, owners and tasks, even while the Schedule is not visible |
| `schedule:admin` | backoffice | as Staff, and may edit |
| Juror (only `scoring:jury`) | backoffice | when visible: non-hidden entries for `jury` or for everyone |
| Registered person (any registration status except cancelled) | Portal | when visible: non-hidden entries for their audience or for everyone |

Audiences in the Portal follow the participation role: `student` → students,
`teacher`/`director` → teachers, `parent` → parents, `chaperone`/`driver` →
chaperones. Teachers, parents and chaperones get two tabs: **"Моята програма"**
and **"Програма на учениците"**. Students get one.

**Redirect to the active contest (dropped).** Built and then removed: the
Portal does not redirect, the „Програма“ button on `/me` is enough. The plan was:
when `/me` opens, it redirects once per
session to `/me/$eventId/schedule` if three things hold: exactly one event has
a non-cancelled registration for the user, today (Sofia) is within
`startsAt…endsAt`, and its Schedule is visible.

## Permission

- New permission: **`schedule:admin`**, which edits everything in the Schedule
  module.
- Reading needs no new permission: Staff and jurors are recognised by the
  permissions they already hold.
- Add it in `scripts/setup-logto-permissions.ts`: a new role "Админ програма",
  and the permission is also bundled into the Organizer role.
- Add a test account in `scripts/create-test-users.ts`.
- Add an `isStaff(principal)` predicate in `core`, next to the existing
  `canAccess…` helpers. Both the backend and the SPA use it.

## Data model (new migration)

```
schedules          id, event_id (unique, FK cascade), visible (default false),
                   timeline_locked (default false), created_at, updated_at
schedule_locations id, schedule_id (FK cascade), name (unique per schedule),
                   sort_order
schedule_entries   id, schedule_id (FK cascade), date, starts_at time null,
                   ends_at time null, title, location_id (FK restrict, null),
                   audiences schedule_audience[] , description, notes,
                   links text[], hidden, shown_at, changed_at, withdrawn_at,
                   created_at, updated_at
schedule_entry_owners entry_id (FK cascade), owner_subject, task, sort_order,
                   PK (entry_id, owner_subject)
```

Database `CHECK`s mirror the Zod limits. `location_id … ON DELETE RESTRICT`
enforces that a Location in use cannot be deleted; the use-case turns it into
a `DomainError` that reports the usage count. Renaming a Location is a plain
update.

## API

Every route is under `/api`, uses `validateJson`/`validateQuery` and is
annotated with `describeRoute`. Every write needs `schedule:admin`, unless
noted otherwise. There are no public routes, and nothing goes into
`PUBLIC_ROUTES`.

| Route | Who |
|---|---|
| `GET /events/:eventId/schedule`: the reader's projection, dates, Day labels, marks | Staff, juror (`requireUser` + a check in the use-case) |
| `PATCH /events/:eventId/schedule`: `visible`, `timelineLocked` | admin |
| `POST /events/:eventId/schedule/entries` | admin |
| `PATCH …/entries/:entryId` (carries `expectedUpdatedAt`) | admin |
| `POST …/entries/:entryId/move`: date/time from the timeline | admin, refused while locked |
| `POST …/entries/:entryId/hidden`, `POST …/days/:date/hidden` (the whole day) | admin |
| `DELETE …/entries/:entryId` (withdraw), `POST …/entries/:entryId/restore`, `DELETE …/entries/:entryId/purge` | admin |
| `PUT …/entries/:entryId/owners` | admin |
| `GET/POST/PATCH/DELETE …/schedule/locations[/:locationId]` | admin (reading was Staff in the plan) |
| `GET …/schedule/staff`: the Owner picker, from `participantDirectory` by Staff scopes, cached | admin |
| `GET …/schedule/my-tasks` | Staff |
| `GET …/schedule/workload`: busy intervals and total time per Owner, overlaps counted once | admin (Staff in the plan) |
| `GET …/schedule/copy-source?sourceEventId=`, `POST …/schedule/copy` `{ sourceEventId, entryIds[], locationIds[] }` | admin |
| `GET …/schedule/export.xlsx` | Staff |
| `GET /me/events/:eventId/schedule`: the Portal tabs | `requireUser`, and the user must have a non-cancelled registration |
| ~~the active-contest hint on `/me`~~ (dropped, see above) | |

**Copy.** The copy only ever adds and never overwrites, so it is allowed at
any time.

- Copied entries move by the difference between the two events' `startsAt`
  dates, so Day 2 stays Day 2.
- Every copied entry arrives **hidden**, with no owners or tasks.
- Locations the copied entries use are added if they are missing, and the
  chosen Locations are added as well.
- The copy runs in a single `unitOfWork.run`.

**Audit.** Writes go through the global audit middleware. Add a `schedule`
value to `auditModuleSchema` and labels in `app/audit/auditActions.ts`, so the
writes show up in the event's History and in the System history.

**Cache.** A per-event in-memory cache holds the Schedule with entries and
locations, and every Schedule write clears it. Each reader's projection is
computed from the cached copy. Responses carry an `ETag`. This assumes one
Railway instance; a second one would need a shared cache.

## Frontend

**Backoffice: the Schedule module** (`id: "schedule"`, event-bound,
`/schedule/:eventSlug/…`, `canAccess` = Staff or juror).

- `/`: the Schedule by day. On a phone it is a day-by-day list; on a desktop
  the timeline can be dragged, with columns where entries overlap. Hidden
  entries are dimmed, withdrawn ones struck through, marks shown. A juror gets
  the read-only list.
- The entry form (a sheet on mobile): Location from the list, Audiences as
  checkboxes, Owners with tasks, and Overlap warnings.
- `my-tasks`: my entries with my task, by date and time, with Overlaps marked.
  Built for the phone.
- `workload`: per Owner.
- `locations`: the list, rename, usage count, "копирай от друго събитие".
- `settings`: visible, timeline lock, "копирай от друго събитие" (pick the
  event, then checkboxes for entries and Locations), Excel export.

**Portal:** `/me/$eventId/schedule`, reached by a „Програма“ button on the
registration page and on the current registrations in `/me` (no redirect). It is built for the phone first, refreshes every 30 s
(`refetchInterval`), and shows the tabs from "Who sees what".

**The Portal must keep its look.** The schedule page is built only from what the
Portal already uses: its layout, typography, colours, cards and tabs (the
registration page and `pages/participant/*`, e.g. `dashboard.css`). It gets no
backoffice components and no new visual language. The same applies to the
backoffice module, which follows the other modules.

Add the `^/schedule(/|$)` pattern to the backoffice `allowedPaths` in
`router.tsx`. The Portal path is already under `/me`.

## Delivery: one commit per step, each with its docs

1. **Backend foundation.** Migration, `core` entities and errors, `isStaff`,
   the repositories, the read projection with marks, Day labels and the
   period, entry CRUD with optimistic locking, hide/withdraw/restore/purge,
   Locations, the `schedule:admin` permission and the audit module. Tests:
   the marks rules with a fake clock, the projection per reader, the 409, the
   blocked Location delete.
2. **Backoffice list and form.** Module registration, the day list, the entry
   form, Locations, settings (visible, lock).
3. **Staff tools.** The desktop timeline with move and lock, Overlap warnings,
   My tasks, Workload, the Owner picker.
4. **Portal and jury.** `/me/events/:eventId/schedule`, the tabs, the active
   contest redirect, the juror's read-only view.
5. **Copy, export, cache.** Copy with checkboxes, Excel export through
   `exceljs`, the in-memory cache and `ETag`.

After every route change, run `bun run gen:api-types`.

## Added after the plan

- **Entry history.** `schedule_entries.updated_by` and a new table
  `schedule_entry_changes` (migration `0028`): one row per write with the
  actor, the action and the changed fields before → after. Endpoint
  `GET …/entries/:entryId/history` (Staff). The general audit log is not used
  for this: it keeps only the request body (no old values, no entry id on
  create, one row for a whole day or copy). The UI shows „Последна промяна“ on
  every entry and an „История“ sheet.
- **Withdraw is labelled „Отмени“** („Отмени записа“ in the form, with a
  confirm dialog); the mark readers see is still „отпада“.
- **Day tabs instead of day headings** on every screen, the Portal included;
  today is the default tab.
- **Timeline first.** „График“ is the default view on a desktop, also in
  Моите задачи (read-only there).
- **Места and Заетост are admin-only**, in the menu and in the API.
- **Audience and Owner chips** with a colour per Audience, shared in
  `ui/components/AudienceBadge.tsx`.
- **No Portal redirect** (see above).

### Docs to update along the way (per `CLAUDE.md`)

- `backend/docs/architecture.md`: the module, its entities and endpoints, and
  a link to ADR 0004
- `backend/docs/logto-setup.md`: `schedule:admin` in the scope table, and the
  access tiers
- `backend/docs/roles-and-screens.md`: the new role and the screens it opens
- `backend/README.md` / `running-locally.md`: only if seeding changes
