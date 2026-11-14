# Permissions redesign — plan

**Status:** Implemented ([build tasks](../../docs/tasks/permissions-redesign/README.md)), not yet rolled out · **Date:** 2026-10-21

Today's 14 Logto scopes grew by copying: `manage:events` covers event setup,
schools, transport questions, all scoring configuration and score corrections;
`manage:accommodation` covers both hotels and buses; `manage:registrations` is
both "see the participant list" and "edit/cancel anyone"; one
`PATCH /registrations/:id` edits the form, the status, attendance and the
certificate flags. This plan replaces them with permissions named
**`<module>:<function>`**, one module per backoffice area. The reasoning is in
[ADR 0001](../../docs/adr/0001-permissions-per-module-function.md); the
vocabulary is in [GLOSSARY.md](../../GLOSSARY.md).

Everything here is implemented on `chore/organizing-modules`; this plan is now
the record of why. [logto-setup.md](./logto-setup.md) describes what the code
enforces, including the rollout steps for an environment still on the old
scopes.

## 1. Rules

- **`<module>:admin` is everything in its module; any other function is one
  job inside it.** No module's admin implies another module's — the Logto
  *Organizer* role bundles them.
- **No read-only roles for people.** Every screen that lists participants reads
  the one `GET /events/:eventId/participants`; it returns the **field groups of
  every permission the caller holds** (a union — more permissions never means
  fewer fields), see §4a and
  [ADR 0002](../../docs/adr/0002-one-participant-list-with-field-groups.md).
  Read permissions exist only for machines, under `service:*`.
- **One write endpoint per purpose**, each with its own permission set —
  never a single endpoint whose fields need different rights.
- The service checks permissions only, never role names.

## 2. Modules and permissions

| Permission | Grants |
|---|---|
| `events:admin` | Creating and configuring **every** event (no per-event assignment), its categories (incl. their subcategory labels) and transport options (the registration-form questions). The participant list: status confirmed/waitlisted, cancellation, form and personal-data edits. Statistics. Change history per event. The single participant export. |
| `events:delete` | Permanently delete an empty event (unchanged rules: name + reason confirmation). Kept apart on purpose. |
| `system:admin` | Everything not tied to one event: schools, event types (incl. their template categories), the global hotel catalog, empty accounts, the **new global history**. |
| `accommodation:admin` | Hotel/room inventory (incl. copy from another event), travel groups, placement runs (incl. their coach proposal). Everything the accommodation desks can do. Status and cancellation of registrations. |
| `accommodation:rooms` | Reception: rooms and who sleeps in them; move a travel group to another hotel; create and edit a participant; accommodation and transport payment; call status, note, attendance intent. |
| `accommodation:arrivals` | Registry: record **arrival** and badge handover; create and edit a participant; accommodation and transport payment; call status, note, attendance intent. |
| `logistics:admin` | Coaches, their escorts, and who sits in which (by hand; the automatic proposal stays in the placement run); everything `logistics:boarding` can do, on every coach. |
| `logistics:boarding` | Bus escort (not the driver), assigned to **one** coach per event by `logistics:admin` (a coach may have several escorts): mark aboard and record the transport payment, for that coach's passengers only. |
| `scoring:admin` | Phases, criteria, jury assignments, copying scoring setup, participant groups; correct a juror's scores; switch phases; every category's board, ranking and public export; certificates; CSV import. |
| `scoring:jury` | Score assigned categories; see the ranking of assigned categories only; mark work turned in while scoring (not clear it). |
| `scoring:coordinator` | Every category's scores read-only (incl. the board's live changes and activity feed), ranking and public export, participant groups, turned-in work. Never scores. |
| `scoring:turn-in` | The minimal turn-in roster and the turned-in marker only. |
| `scoring:certificates` | The certificates page only (the Certificates field group and its own write). |
| `service:read-registrations` | M2M: read registrations. |
| `service:read-scores` | M2M: read scores/results. |
| `service:read-accommodation` | M2M: read the participant list with the accommodation field groups. |
| `service:ingest-scores` | M2M: Git Gate automatic scores. (Moodle has no account — its results arrive as a CSV that staff import in `/scoring`.) |

## 3. Logto roles

| Role | Permissions | Replaces (legacy / current) |
|---|---|---|
| Организатор | `events:admin`, `system:admin`, `accommodation:admin`, `logistics:admin`, `scoring:admin` | current Organizer / Admin |
| Организатор (изтриване) | Организатор + `events:delete` | current event-deletion administrator |
| Админ настаняване | `accommodation:admin` | logistics `admin` (hotel side; with Админ логистика) |
| Рецепция | `accommodation:rooms` | logistics `hotel`, current Hotel reception |
| Регистратура | `accommodation:arrivals` | logistics `registrar`, current Admissioner |
| Админ логистика | `logistics:admin` | logistics `admin` (bus side; with Админ настаняване) |
| Придружител автобус | `logistics:boarding` | logistics `bus`, current Bus staff |
| Админ оценяване | `scoring:admin` | score `admin` |
| Жури | `scoring:jury` | score `jury`, current Judge |
| Координатор | `scoring:coordinator` | score `team` |
| Предадени работи | `scoring:turn-in` | current Work-submission desk |
| Сертификати | `scoring:certificates` | — |
| Service consumer (M2M) | `service:read-registrations`, `service:read-scores`, `service:read-accommodation` | current Service consumer |
| Git Gate (M2M) | `service:ingest-scores` | current Automatic scoring service |

Shared desk accounts vs. personal accounts is an operational choice per event;
the permissions work the same either way.

## 4. Endpoint map (current → new)

Public and self-service routes (`/me/**`, own registration, statistics,
health, docs, invoice lookup) are unchanged. `GET /events`, `GET /events/:id`,
categories/subcategories/transport-options/schools reads stay "any
authenticated principal".

### Events and System

| Route | Now | New |
|---|---|---|
| `POST /events`, `PATCH /events/:id`, `POST /events/:eventId/categories` | `manage:events` | `events:admin` (+ `accommodation:admin` when copying hotels) |
| `PATCH/DELETE /categories/:id`, subcategory writes | `manage:events` | `events:admin` (subcategories become labels — separate change) |
| `/event-types/**` | `manage:events` | `system:admin` |
| `GET /schools/types`, `POST /schools`, `PATCH /schools/:id` | `manage:events` | `system:admin` |
| `POST/PATCH/DELETE /events/:eventId/transport-options/**` | `manage:events` | `events:admin` |
| `GET /accounts/empty` | `manage:events` \| `manage:registrations` | `system:admin` |
| `GET /admin/events` (the shared event picker) | `manage:events` \| `manage:turn-in` | any backoffice permission; a holder of only `scoring:jury` gets just the events with a jury assignment |
| `GET /events/:eventId/participants` | `manage:registrations` | **The one participant list** — any permission in §4a; fields per §4a. Cancelled rows only on request and only for `events:admin` |
| `GET/POST /events/:eventId/export/participants[/schema]` | `manage:registrations` | `events:admin` |
| `POST /registrations/:id/cancel` | `manage:registrations` | `events:admin` \| `accommodation:admin` |
| **New** `POST /events/:eventId/participants` — staff create a participant (legacy "Добави участник"; `desk-register` on `feat/mobile-bus-boarding`); an existing account is found by exact e-mail or phone, otherwise one is created | — (self-service only) | `events:admin` \| `accommodation:admin\|rooms\|arrivals`; marking them arrived at once only `accommodation:arrivals\|admin` |
| `PATCH /registrations/:id` — form fields | `manage:registrations` | `events:admin` \| `accommodation:admin\|rooms\|arrivals`. Setting `transportationType` to `personal` also takes the participant off their coach; `accommodationType` to `personal` takes them out of their room |
| `PATCH /registrations/:id` — `status` | `manage:registrations` | **new** `PATCH /registrations/:id/status`: `events:admin` \| `accommodation:admin` |
| `PATCH /registrations/:id` — `attended` | `manage:registrations` | **removed**, derived from arrival |
| `PATCH /registrations/:id` — certificate flags | `manage:registrations` | **new** endpoint, see Scoring |
| `PATCH /registrations/:id/profile` | `manage:registrations` | `events:admin` \| `accommodation:admin\|rooms\|arrivals` |
| A participant's phone and e-mail (their Logto sign-in) | participant only, with a code | Unchanged, deliberately: no staff endpoint; staff set them only when creating a participant |
| `GET /audit-log`, `GET /audit-log/actors` | `read:audit` | `system:admin` (any filter — the **new** global view); `events:admin` only with an `eventId` filter (new check). New: a "no event" filter, a module filter, and each entry carries its event name and its object's display name |
| `DELETE /events/:id` | `delete:events` | `events:delete` |

### Accommodation

| Route | Now | New |
|---|---|---|
| `/hotels/**` (global catalog) | `manage:accommodation` | `system:admin`; `GET /hotels` also `accommodation:admin` (to pick catalog hotels for an event) |
| `/events/:eventId/hotels/**` (incl. `copy-from`) | `manage:accommodation` | `accommodation:admin` |
| `GET …/travel-groups`, placement preview/runs/commit/discard | `manage:accommodation` | `accommodation:admin` |
| `PATCH`/`DELETE …/accommodation/placements/:travelGroupId` (move a group to another hotel / out of it), `POST …/travel-groups/:travelGroupId/split`, `PATCH …/participants/:registrationId/travel-group` | `manage:accommodation` | `accommodation:rooms\|admin` (legacy hotel desk) |
| `GET …/accommodation/board`, `GET …/hotels/:eventHotelId/board`, `GET …/rooms` | `rooms` \| `accommodation` | `accommodation:rooms\|admin` |
| `POST …/rooms`, `PATCH/DELETE /rooms/:id`, `PUT /rooms/:id/occupants` | `manage:accommodation:rooms` only | `accommodation:rooms\|admin` (module admin now included) |
| `GET /events/:eventId/accommodation/participants` | all five ops scopes | **Removed** — folded into `GET /events/:eventId/participants` |
| `POST …/arrival`, `POST …/badge` | `manage:arrivals` | `accommodation:arrivals\|admin` |
| `PATCH …/attendance-intent`, `…/call-status`, `…/note` | accommodation \| rooms \| arrivals | `accommodation:admin\|rooms\|arrivals` |
| `PATCH …/payment` — two fields: accommodation and transport (one `transportStatus`, paid in advance or on the bus; briefly split in two, merged back by migrations 0036/0037) | accommodation \| rooms \| boarding, no per-field check | accommodation: `accommodation:admin\|rooms\|arrivals`; transport: those desks, `logistics:admin`, `logistics:boarding` only for passengers of the coach they escort; the last write wins. A field outside the caller's set → 403 (per-field check) |

### Logistics

| Route | Now | New |
|---|---|---|
| `GET/POST/PATCH/DELETE /events/:eventId/buses/**` | `manage:accommodation` | `logistics:admin`; `GET` also `logistics:boarding` (their own coach only) |
| **New** `PUT /events/:eventId/buses/:busId/escorts` (escort accounts of a coach; an account escorts at most one coach per event) | — | `logistics:admin` |
| `PATCH …/participants/:registrationId/bus` | `manage:accommodation` | `logistics:admin` |
| `POST …/boarding` | `manage:boarding` | `logistics:admin`; `logistics:boarding` only for passengers of the coach they escort (new check, 403) |
| Participant list | — | `GET /events/:eventId/participants` (Basics + Travel groups); for `logistics:boarding` without another permission, only the passengers of the coach they escort |

### Scoring

| Route | Now | New |
|---|---|---|
| `GET /judges` | `manage:events` | `scoring:admin`; lists users holding `scoring:jury` (`listJudgesFn`) |
| phases, criteria, scoring-config, jury, `scoring/copy-from` | `manage:events` | `scoring:admin` |
| participant groups (`…/participant-groups/**`, `/registrations/:id/participant-group`) | `manage:events` | `scoring:admin\|coordinator` |
| `GET /scoring/overview`, `GET /events/:eventId/scoring-board` | `manage:scores` \| `manage:events` | `scoring:jury\|admin\|coordinator`; the overview takes the **selected event** instead of picking the running one. A juror may open any assigned event; scoring writes still only while it runs (read-only board with an explanation otherwise) |
| `PUT /registrations/:id/scores/jurors/:jurySubject` | `manage:events` | `scoring:admin` |
| own scoring, `my-scores`, `scores`, `scores/finish` | `manage:scores` | `scoring:jury` |
| `POST /registrations/:id/scoring/turn-in` | `manage:scores` | `scoring:jury` |
| `POST /events/:eventId/scores/import` (incl. the Moodle CSV) | `manage:scores` | `scoring:admin` |
| `POST /events/:eventId/scores/ingest` | `write:scores:external` | `service:ingest-scores` |
| `…/categories/:id/results`, `…/subcategories/:id/results` | `read:scores` | `scoring:admin\|coordinator`, `scoring:jury` (assigned categories only — new check), `service:read-scores` |
| `GET /events/:eventId/turn-ins` | `manage:turn-in` | **Removed** — `GET /events/:eventId/participants` (Basics + Turn-in) |
| `PATCH /registrations/:id/turn-in` | `manage:turn-in` | `scoring:turn-in\|coordinator\|admin` |
| Certificates list + **new** `PATCH /registrations/:id/certificate` | (`manage:registrations`) | list: `GET /events/:eventId/participants` (Certificates group, rank/laureate computed server-side); write: `scoring:certificates\|admin` |
| `GET /events/:eventId/scoring-board/changes` (replaced the former `/ws/scoring` socket) | — | `scoring:jury\|admin\|coordinator`, as the board |

### 4a. Participant field groups

`GET /events/:eventId/participants` returns the union of the groups below over
every permission the caller holds. Searching on a screen covers only the
columns it shows — no field is sent just to be searchable.

| Group | Fields | Permissions |
|---|---|---|
| Basics | id/code, names, school, city, grade, category/subcategory, status | any permission below |
| Travel | phone, guardian name, hotel, coach, travel group (name only), boarded, transport payment, transport answers | `logistics:*`, `accommodation:*`, `events:admin` |
| Accommodation | room, travel group, accommodation payment, will attend, call status, note, arrival/badge | `accommodation:*`, `events:admin`, `service:read-accommodation` |
| Personal | e-mail, birthdate, gender, diet, t-shirt, guardian phone, region, parent from the form, who pays + invoice details | `accommodation:*`, `events:admin` (as legacy "Преглед" for hotel/registrar) |
| Certificates | the two certificate flags, rank, laureate, attended | `scoring:certificates`, `scoring:admin`, `events:admin` |
| Turn-in | turned in at, attended | `scoring:turn-in`, `scoring:coordinator`, `scoring:admin` |
| Awards | the guardian's kind (teacher / parent / other, none when travelling alone) and given + family name — no phone | `scoring:coordinator`, `scoring:admin` |
| Admin | cancellation (who/when/why), created/updated | `events:admin` |

Rows: active registrations by default; cancelled ones only with an explicit
filter, allowed to `events:admin` only. A caller whose only participant-list
permission is `logistics:boarding` gets just the passengers of the coach they
escort (none without a coach). One whose only way to the Travel group is
`logistics:boarding` but who holds another list permission (e.g. the turn-in
desk) gets every row, with Travel only on the passengers of their coach. `service:read-accommodation` gets the
Basics, Travel and Accommodation groups; `service:read-registrations` keeps
its own routes.

### Service

| Route | Now | New |
|---|---|---|
| `GET /registrations/:id`, `GET /events/:eventId/registrations` | `read:registrations` | `service:read-registrations` |

## 5. Screens

| Screen | Now | Change |
|---|---|---|
| `/admin` (event-independent pages: schools, catalog, hotels, empty accounts) | `manage:events` | Move to `/system` (`system:admin`); the global history lives there too |
| Backoffice entry | `isAdmin()` = `manage:events` \| `manage:registrations` | `/` keeps the dashboard of module cards, one card per module the user holds any permission in; exactly one module → skip the dashboard and open it (one allowed event → select it too). Anyone with 2+ modules gets the module rail (not only organizers), except in `/accommodation`; on phones the modules sit at the top of the module's drawer menu |
| `/admin/events/:slug/*` tabs | mostly visible to every admin | Move to `/events/:slug/*`, which keeps: overview, participants, categories, transport options, statistics, export, history, settings |
| `/admin/events/:slug/admission` | sets `attended` | **Removed** — arrival lives at `/accommodation/:slug/registry` |
| `/admin/events/:slug/transport` | options + coaches | Options stay; coaches move to `/logistics/:slug` (see Logistics pages below) |
| `/admin/events/:slug/hotels` | hotel inventory | Moves into `/accommodation/:slug` |
| `/admin/events/:slug/scoring`, `jury`, `results`, `certificates` | admin tabs | Move into `/scoring/:eventSlug` — see the Scoring pages table below |
| `/scoring` (board, running event implicit), `/scoring/turn-in` (own event dropdown) | — | `/scoring/:eventSlug/*`; the turn-in dropdown goes |
| Event choice | one picker per module | **One shared event picker** at the top of each event-bound module's side menu (in `/accommodation`, its legacy top bar is unchanged and only reads the shared choice); every event-bound module is `/<module>/:eventSlug/…`; switching module keeps the slug; the last choice is remembered in the browser; nothing remembered (or no longer allowed) → show the picker |
| `/accommodation/:slug/bus-boarding`, `in-bus` | accommodation | Move to `/logistics/:slug` (see Logistics pages below); `/accommodation` design otherwise kept |
| `/accommodation/:slug/participants` | — | Keeps the transport payment column; transport type is an inline select again (legacy); "Добави участник" button, also on the Registry |
| `/accommodation/:slug/all-data`, `statistics` | all accommodation desks | **Removed from `/accommodation`** (legacy: admin only). Statistics live only in `/events`; All data becomes an export preset |
| `/admin/audit-log` | — | **New** global history at `/system/history`: the per-event history page plus an **Event** column and filter (incl. "no event" for schools, types, catalog, accounts) and a **Module** column and filter (derived from the action). No participant filter (that lives in the event's own history). The participant column becomes **Object**: the name of whatever the entry changed (participant code + name, school, hotel, room, coach, …), resolved by the server. `/events/:slug/history` stays and shares the component (gains Module and Object too); clicking an event in the global view only filters by it |
| Export | participant field groups | Add "Настаняване" (hotel, room, travel group, payment) and "Логистика" (coach, transport answers, transport payment, boarded/arrived) groups; saved presets "All data" and "Транспорт" (legacy all-data and transport-export) |

### Logistics pages (`/logistics/:eventSlug/…`, side navigation, hidden without the permission)

Separate pages, as in legacy, in the new design; tables like today's bus
screens with **no ДЕЙСТВИЯ column** (logistics never edits a registration).

| Page | Permissions | What it does |
|---|---|---|
| Автобуси | `logistics:admin` | Coaches (name, route, operator, capacity, departure, seats taken) and each coach's escorts, picked from accounts holding `logistics:boarding` |
| Разпределение | `logistics:admin` | Everyone wanting organised transport with their coach; move one person or a selection by hand (pinned; one change in the history, whatever the count); set the boarding status one by one, and mark a selection not aboard at once; "without a coach" filter; in a grouping, those in another coach than most of their group can be highlighted; the filters and the grouping are kept in the URL; a link to the accommodation placement run, which makes the automatic proposal |
| Качване в автобус | `logistics:boarding`, `logistics:admin` | Mark aboard and record the transport payment (the former В автобуса, whose `/in-bus` now redirects here); escort sees only their coach (no coach filter), admin filters by coach |

An escort with no coach for the selected event sees "Не сте разпределени в
автобус за това събитие" on both screens.

### Scoring pages (`/scoring/:eventSlug/…`, side navigation, hidden without the permission)

| Page | Permissions |
|---|---|
| Оценяване (board) | `scoring:jury` (assigned categories), `scoring:coordinator` (read-only), `scoring:admin` |
| Класиране (ranking + public export) | `scoring:admin`, `scoring:coordinator`, `scoring:jury` (assigned categories) |
| Предадени работи | `scoring:turn-in`, `scoring:coordinator`, `scoring:admin` |
| Групи участници | `scoring:coordinator`, `scoring:admin` |
| Допълнителни категории | `scoring:coordinator`, `scoring:admin`, `events:admin` |
| Сертификати | `scoring:certificates`, `scoring:admin` |
| Настройка (phases, criteria, copy, CSV import), Жури (assignments) | `scoring:admin` |

## 6. Data changes

- **Arrival merge:** `registrations.attended` and `participant_logistics.arrivedAt`
  record the same fact. Arrival becomes the single source; `attended` is
  derived (participant status track, export filter/column). Migration: for each
  registration with `attended = true` and no `arrivedAt`, set `arrivedAt`.
- **Subcategories → labels** on the category, required at registration when the
  category defines any — a separate change; the permission (`events:admin`)
  does not depend on it.

## 7. Rollout — at once, by hand, between events

1. Logto console → API resource: create all permissions in §2.
2. Create the roles in §3.
3. Reassign every staff user from old roles to new ones (mapping in §3).
4. Reassign M2M apps; **check whether Git Gate / other consumers request
   scopes by name** in their token call — they must switch to the `service:*`
   names in the same window.
5. Deploy backend + frontend together (frontend `logtoConfig.ts` requests the
   new scope list).
6. Staff sign out and in again (old access tokens still carry old scopes until
   they expire).
7. Delete the old permissions and roles from Logto.

## 8. Implementation order (one branch, shipped together)

The work is sliced into ten build tasks, by module and end to end, in
[`docs/tasks/permissions-redesign/`](../../docs/tasks/permissions-redesign/README.md):
the base (permission names, the one participant list, the backoffice shell),
then Events, System, payments, Accommodation, Logistics and Scoring, then the
docs sweep and rollout. Everything lands on one branch and ships together
(§7). From `feat/mobile-bus-boarding` only desk registration, the legacy look
of `/accommodation` and the parent-details dialog are carried over.

## 9. Not decided here

- Nothing: every question on the wayfinder map (`docs/wayfinder/permissions-redesign/`) is decided or ruled out of scope (substitutions, Git Gate, subcategory labels).
