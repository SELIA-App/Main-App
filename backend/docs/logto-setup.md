# Logto setup — registration service

This service is a **stateless Logto resource server** (validates incoming
access-token JWTs, never issues user tokens or holds sessions) **and a
machine-to-machine (M2M) client** of Logto's Management API (to read participant
data via the ParticipantDirectory port). Login/token issuance happen client ↔
Logto directly; the only token this service *obtains* is its own M2M token.

> **This project uses self-hosted Logto**, run locally via `docker-compose.yml`
> (see [running-locally.md](./running-locally.md)). Nothing in the code is
> cloud- or self-hosted-specific: every endpoint is derived from
> `LOGTO_ENDPOINT`, so pointing it at a Logto Cloud tenant URL works too. The
> **only** self-hosted-specific value is `LOGTO_MANAGEMENT_API_RESOURCE` (see
> below).

## Environment

| Variable | Purpose |
|---|---|
| `LOGTO_ENDPOINT` | Logto core endpoint. Self-hosted local: `http://localhost:3001`. Cloud: `https://<tenant>.logto.app`. |
| `LOGTO_API_RESOURCE` | The registration API **resource indicator** — the expected token `aud`. |
| `LOGTO_M2M_CLIENT_ID` | This service's machine-to-machine application id. |
| `LOGTO_M2M_CLIENT_SECRET` | Its M2M application secret. |
| `LOGTO_MANAGEMENT_API_RESOURCE` | Management API indicator. **Self-hosted (default tenant): `https://default.logto.app/api`** — a reserved indicator, *not* your URL. Cloud: `${LOGTO_ENDPOINT}/api`. |
| `LOGTO_CONNECTORS_URL` / `LOGTO_CONNECTORS_TOKEN` | *Optional.* Base URL and bearer token (that service's `AUDIT_API_TOKEN`) of the webhooks-handler service whose `GET /audit-log` backs the System screen „Известия от Logto“ (`GET /logto-notifications`). Unset → that endpoint answers 503. |

### Self-hosted specifics

- **Endpoints are identical to Cloud**, just under your own origin: issuer
  `${LOGTO_ENDPOINT}/oidc`, JWKS `${LOGTO_ENDPOINT}/oidc/jwks`, token
  `${LOGTO_ENDPOINT}/oidc/token`, Management API base `${LOGTO_ENDPOINT}/api`.
- **Management API indicator gotcha:** on self-hosted, the default tenant's
  Management API resource is the fixed string `https://default.logto.app/api`
  even though your instance runs at `http://localhost:3001`. Use that literal
  value for `LOGTO_MANAGEMENT_API_RESOURCE`.
- **Admin Console** runs at `${ADMIN_ENDPOINT}` (compose maps it to
  `http://localhost:3002`); the core/OIDC API is at `http://localhost:3001`.
- **Split-horizon (only when you containerize the backend later):** tokens carry
  the issuer from Logto's `ENDPOINT` (`http://localhost:3001`). A backend running
  in the same Docker network reaches Logto at `http://logto:3001`, which won't
  match that issuer. Keep the host-run setup for now, or align `ENDPOINT` and the
  backend's `LOGTO_ENDPOINT` (e.g. via a shared hostname) in Phase 5.

Derived (not configured): issuer `${LOGTO_ENDPOINT}/oidc`, JWKS
`${LOGTO_ENDPOINT}/oidc/jwks`. On each request the service validates the token's
**issuer, audience, expiry, and signature** (via JWKS). No secrets are needed to
validate tokens — only the public JWKS, fetched and cached automatically.

## 1. Register the API resource

Logto Console → **API resources** → create one whose **indicator** equals
`LOGTO_API_RESOURCE` (e.g. `https://api.selia.example/registration`). The
indicator is an identifier, not a URL that must resolve.

## Access model (important)

Not everything is scope-gated. The endpoints fall into four tiers:

- **Public (no token):** participant statistics — counts of confirmed
  registrations only, and a participant list of confirmed, waitlisted **and**
  cancelled ones, one (latest) registration per participant — for open and closed
  events (`GET /events/:idOrSlug/statistics`), the
  confirmed-registration counter shown on every contest page
  (`GET /events/:idOrSlug/confirmed-count`, cached 30s server-side / 60s in the
  browser),
  infrastructure health probes (`GET /health`), and the API docs
  (`GET /openapi.json`, `GET /docs`). Anyone can browse, logged in or not — no
  scope, no role.
- **Any logged-in user (no scope):** self-registration
  (`POST /events/:id/registrations`), cancellation of their own registration
  during the registration period (`POST /events/:id/registrations/me/cancel`),
  Bulgarian company lookup for invoice generation
  (`GET /invoice/company-details/:companyEik`), filling in their own missing
  personal details (`PATCH /me/profile` — details that are already set can't be
  changed, 409), and storing a teacher's subject (`PUT /me/teacher-subject`).
  Being an authenticated **user** principal is enough (service/M2M tokens are
  rejected). **Participants need no Logto role.**
- **Authenticated principal (default auth gate, no specific scope):**
  open event catalog, event reference data, category templates, and logistics questions
  needed during the authenticated registration wizard and operational views:
  `GET /events`, `GET /events/:id` (by id or slug; without a backoffice
  permission both give only `open` events), `GET /events/:eventId/categories`,
  `GET /categories/:categoryId/subcategories`,
  `GET /events/:eventId/transport-options`, `GET /schools`,
  `GET /schools/cities`, and the caller's own data: `GET /me`,
  `GET /me/registrations`, `GET /me/profile`, `GET /me/participant-code`, and
  `GET /me/account/linking`.
- **User principal, checked in the use-case (no scope):** the Schedule reads
  `GET /events/:eventId/schedule` takes `requireUser()`, then the use-case decides: **Staff** (any backoffice
  permission other than only `scoring:jury`, see `isStaff` in
  `src/core/permissions.ts`) read everything; a **juror** (only `scoring:jury`)
  reads the entries of the event's period for the jury or for everyone,
  hidden ones too, whether or not the Schedule is visible; anyone else gets 403.
  The Staff tools `GET /events/:eventId/schedule/my-tasks` and
  `GET /events/:eventId/schedule/entries/:entryId/history`, and the Excel export
  `GET /events/:eventId/schedule/export.xlsx` take `requireUser()` too, and the
  use-case lets only Staff in (a juror gets 403).
  `GET /me/events/:eventId/schedule` (the Portal's Schedule) takes `requireUser()`
  and the use-case answers only a caller with a non-cancelled registration for
  the event or with `events:admin` (who reads it as teachers/directors and
  chaperones, registered or not), and only while the Schedule is visible
  (otherwise 404).
  Every Schedule write is `schedule:admin` (the scope table below). Nothing in
  the Schedule is public.
- **Permission-gated (roles required):** staff and other services only — see
  the tables below. Permissions are named `<module>:<function>`
  ([ADR 0001](../../docs/adr/0001-permissions-per-module-function.md)); the
  full list lives in `src/core/permissions.ts`, and `requireScopes(...)` /
  `requireAnyScope(...)` only accept names from it. The shared event picker
  (`GET /admin/events`) accepts any staff permission; a caller whose only staff
  permission is `scoring:jury` gets just the events they have a jury assignment
  in. The event's team (`GET /events/:eventId/team`) is read by any of
  `events:admin`, `schedule:admin` or `logistics:admin` (the team page and the
  Owner and escort pickers); changing it is `events:admin`. Being on a team
  grants no permission ([ADR 0009](../../docs/adr/0009-event-team-is-a-list-not-access.md)).

### Accommodation & logistics: capability scoping, not row scoping

The accommodation desks (admin / reception / Registry) are **not restricted to
a particular hotel**: a reception account can read and edit rooms in *every*
hotel of the event; the hotel selector in the UI is a filter, not a permission
boundary. The one row-scoped permission is the escort: `logistics:boarding`
without `logistics:admin` works only on the coach the `logistics:admin` made
them escort (`PUT /events/:eventId/buses/:busId/escorts`; one coach per escort
per event). They see only that coach in `GET /events/:eventId/buses`, only its
passengers in the participant list (when boarding is their only list
permission), and boarding, the transport payment, Logistics' call status
and „Няма да дойде“ for anyone else are refused with 403.

What the permissions do separate is *capability*: an escort cannot mark people
arrived, the Registry cannot rewrite rooms, and neither can run the placement
algorithm. The one shared read is the participant list
`GET /events/:eventId/participants` (see below), which every desk reaches via
`requireAnyScope(...)` (one-of) rather than `requireScopes(...)` (all-of); what
each caller receives is decided by field groups, not by separate endpoints.

### The one participant list: field groups

`GET /events/:eventId/participants` serves every screen that lists
participants ([ADR 0002](../../docs/adr/0002-one-participant-list-with-field-groups.md)).
Each row carries **Basics** (code, names, school, city, grade, category,
additional categories by name, status) plus the union of the groups the caller's permissions unlock
(`groups` in the response names them; a missing group is omitted):

| Group | Unlocked by |
|---|---|
| Travel (phone, guardian, transport, hotel, coach, boarding, transport payment) | `events:admin`, `accommodation:*`, `logistics:*`, `service:read-accommodation` |
| Accommodation (travel group, room, accommodation payment, attendance intent, call status, note, arrival, badge) | `events:admin`, `accommodation:*`, `service:read-accommodation` |
| Personal (e-mail, birthdate, gender, diet, t-shirt, guardian phone, region, parent from the form, who pays + invoice, teacher subject) | `events:admin`, `accommodation:*` |
| Certificates (the written mark per participation, server-side rank and laureate per participation, attendance) | `events:admin`, `scoring:admin`, `scoring:certificates` |
| Turn-in (turned in at) | `scoring:admin`, `scoring:coordinator`, `scoring:turn-in` |
| Awards (the guardian's kind and two names, for the first places at Награждаване; no phone) | `scoring:admin`, `scoring:coordinator` |
| Admin (cancellation, timestamps) | `events:admin` |

Holding none of these permissions → 403 (e.g. `scoring:jury`, `system:admin`).
Rows are active registrations; `?includeCancelled=true` adds cancelled ones and
is allowed to `events:admin` only (403 otherwise). The groups are defined in
`src/core/entities/participant-list.ts`.

The expanded table's Excel export
(`POST /events/:eventId/export/participant-table`) takes the same one-of
permissions (anonymous → 401, none of them → 403). The SPA sends the table it
built from its own list response, so the workbook can hold no field beyond the
caller's groups; the server only renders it.

Staff may create a participant (`POST /events/:eventId/participants`, after
`POST …/participants/lookup`: an existing account is found by exact e-mail or
phone, otherwise one is created in Logto; `events:admin`, `accommodation:admin`
or `accommodation:rooms` — not the Registry desk, which substitutes instead) and
edit the form fields (`PATCH /registrations/:id`, `events:admin` or any
accommodation desk). Part of those bodies needs more: marking the new
participant arrived needs `accommodation:arrivals` or `accommodation:admin`
(403 otherwise), so of those who may create one only the accommodation admin. Arrival is the one fact behind
"attended": it is recorded only at the Registry (`POST …/arrival`) and the
`attended` flag the participant, the roster and the export show is derived from
it — no route sets it. Nobody on staff can change a participant's phone or e-mail after creation — they are the
Logto sign-in, and no staff route accepts them. Setting `transportationType` to
`personal` also takes the participant off their coach, and setting
`accommodationType` to `personal` takes them out of their room.

Some writes are intentionally shared, because more than one desk legitimately
performs them: `…/attendance-intent`, `…/call-status`, `…/note` and a travel
group's note (`PATCH /events/:eventId/travel-groups/:travelGroupId/note`) (any of
`accommodation:admin`, `accommodation:rooms`, `accommodation:arrivals`), and
`…/payment`, whose two fields are checked one by one: accommodation payment
needs one of those three desks; the transport payment (one status, paid in
advance or on the bus, the last write wins) needs one of those desks,
`logistics:admin` or `logistics:boarding`; a field outside the caller's set
refuses the request with 403. „Няма да дойде“ is one fact, set by
the desks (`…/attendance-intent`), the Registry (`…/arrival`) and the coach
(`POST …/not-coming`, `logistics:admin|boarding`); the call status is not
shared: the desks' is `…/call-status`, Logistics' own is
`…/logistics-call-status` (`logistics:admin|boarding`). While „Няма да дойде“
is set, turn-in (`PATCH /registrations/:id/turn-in`) and every score write (`…/scores`,
`…/scores/finish`, `…/my-scores`, `…/scores/jurors/:jurySubject`) are refused
with 409, whatever the scoring permission.

See `docs/accommodation-phase0.md` for the reasoning and the open questions.

So a brand-new Logto user can browse events and register themselves immediately;
you only assign roles to **staff** and **service** apps.

## 2. Define permissions on the API resource

Create exactly these permissions on the API resource. This table equals
`PERMISSIONS` in `src/core/permissions.ts` (a test keeps them equal).

| Permission | Grants |
|---|---|
| `events:admin` | Create and update events (copying hotels at creation via `copyHotelsFromEventId` additionally needs `accommodation:admin`); categories and subcategories (`POST /events/:eventId/categories`, `PATCH/DELETE /categories/:id`, subcategory writes); per-event transport option groups; browse event participants (`GET /events/:eventId/participants`, every field group and cancelled rows); edit registrations (`PATCH /registrations/:id` form fields, with the decision about additional participations when the main category changes; the status via `PATCH /registrations/:id/status`, one-of with `accommodation:admin`); a person's participations: list, add and remove an additional one (`GET|POST /events/:eventId/participants/:registrationId/participations`, `DELETE …/participations/:participationId`, one-of with `scoring:admin|coordinator`; list and add also with `accommodation:arrivals|admin`); category settings, among them „само допълнителна“, hidden from public data, the allowed roles and the required category (`PATCH /categories/:id`); a category's labels („Етикети“; `PUT /categories/:id/labels`, event categories and templates alike); register a participant on the spot (`POST /events/:eventId/participants`, `POST …/participants/lookup`, one-of with `accommodation:admin|rooms`); substitute a participant (`POST …/participants/:registrationId/substitute`, after the exact search `POST /events/:eventId/substitution/lookup`) and complete a student's registration (`GET|PUT …/participants/:registrationId/completion`), also at the Registry (`at: "registry"`); cancel registrations (`POST /registrations/:id/cancel`, one-of with `accommodation:admin`); correct a participant's Logto personal details (`PATCH /registrations/:id/profile`, one-of with the accommodation desks); read one event's audit trail (`GET /audit-log[/actors]` with an `eventId` filter; without it, 403); the event's team (`GET/POST /events/:eventId/team`, `GET /events/:eventId/team/candidates`, `DELETE /events/:eventId/team/:subject`), editing a member's roles of ours (`GET /events/:eventId/team/roles`, `PATCH /events/:eventId/team/:subject/roles`; never one's own; only roles whose every permission the caller holds or administers through `<module>:admin`, never `events:delete` or `service:*` unless held), including making a sign-in account with a generated password for someone with none and putting it on the team (`POST /events/:eventId/team/accounts`). Does **not** allow permanent event deletion. |
| `events:delete` | Delete an empty event (0 participants) with name confirmation (`DELETE /events/:id`). |
| `system:admin` | Event types and their template categories (`/event-types/**`); schools (`GET /schools/types`, `POST /schools`, `PATCH /schools/:id`); the global hotel catalog (`GET/POST /hotels`, `PATCH /hotels/:hotelId`); empty accounts (`GET /accounts/empty`); „Потребители с роли“: the holders of our roles, any account by search, a new sign-in account with no role, correcting an account's two names, and giving and taking **any** role of ours except on one's own account (`GET /accounts/with-roles`, `GET /accounts/roles`, `GET /accounts/search`, `POST /accounts`, `PATCH /accounts/:subject/names`, `PATCH /accounts/:subject/roles`; ADR 0010); the whole audit trail (`GET /audit-log`, `GET /audit-log/actors`, any filter — including `noEvent` and `module`; the SPA's `/system/history`); the Logto notification log (`GET /logto-notifications`; the SPA's `/system/logto-notifications`); work declarations and their signatures („Служебни декларации“: `GET/POST /work-declarations`, `PATCH/DELETE /work-declarations/:id`, `GET /work-declarations/signers`, `POST /work-declaration-signatures`, `PATCH/DELETE /work-declaration-signatures/:id`; the SPA's `/system/work-declarations`). |
| `accommodation:admin` | Read the hotel catalog (`GET /hotels`); an event's hotels (`/events/:eventId/hotels/**`, incl. `copy-from`); travel groups (`GET …/travel-groups`); placement runs (preview, run, commit, discard); everything the three desks can do; confirm or waitlist and cancel registrations (`PATCH /registrations/:id/status`, `POST /registrations/:id/cancel`). |
| `accommodation:rooms` | Reception: the accommodation board of all hotels (`GET …/accommodation/board`), per-hotel board and rooms, create/edit/delete rooms and set who sleeps in them; move a travel group to another hotel or take it out of its hotel (`PATCH`/`DELETE …/accommodation/placements/:travelGroupId`), split a travel group (`POST …/travel-groups/:travelGroupId/split`), move a participant into another group (`PATCH …/participants/:registrationId/travel-group`); attendance intent, call status, note, a travel group's note, accommodation and transport payment; add a participant (`POST /events/:eventId/participants`, after `POST …/participants/lookup`) and edit the form fields (`PATCH /registrations/:id`, never phone or e-mail); correct personal details. |
| `accommodation:arrivals` | Registry: record arrival and badge handover (`POST …/arrival`, `POST …/badge`); list a person's participations and add an additional one (`GET|POST /events/:eventId/participants/:registrationId/participations`, one-of with `scoring:admin|coordinator` and `events:admin`; not remove); poll the Registry's changes since the last poll (`GET /events/:eventId/registry/changes`); attendance intent, call status, note, a travel group's note, accommodation and transport payment; edit the form fields (`PATCH /registrations/:id`, never phone or e-mail) — but not add a participant; correct personal details; substitute a participant (`POST …/participants/:registrationId/substitute`, after the exact search `POST /events/:eventId/substitution/lookup`) and complete a student's registration (`GET|PUT …/participants/:registrationId/completion`), also at the Registry (`at: "registry"`). |
| `logistics:admin` | Coaches (`/events/:eventId/buses/**`), their escorts (`PUT /events/:eventId/buses/:busId/escorts`; new escorts from the event's team, read with `GET /events/:eventId/team`; with `grantRole` it gives the role „Придружител автобус“ to escorts who lack it) and who sits in which (`PATCH …/participants/:registrationId/bus`, or a selection at once in `Разпределение`: `PATCH /events/:eventId/bus-assignments`, one entry in the change history); mark boarding; Logistics' own call status (`PATCH …/participants/:registrationId/logistics-call-status`) and „Няма да дойде“ (`POST …/participants/:registrationId/not-coming`); mark a selection not aboard at once in `Разпределение` (`POST /events/:eventId/boarding/not-boarded`, one entry in the change history); the transport payment; the boarding changes since the last poll (`GET /events/:eventId/boarding/changes`); substitute a participant (`POST …/participants/:registrationId/substitute`, after the exact search `POST /events/:eventId/substitution/lookup`) and complete a student's registration (`GET|PUT …/participants/:registrationId/completion`), on the coach only (`at: "coach"`). |
| `logistics:boarding` | Bus escort, for the one coach they escort: see it (`GET /events/:eventId/buses`), mark its passengers aboard (`POST …/boarding`), record their transport payment, Logistics' own call status (`PATCH …/logistics-call-status`) and „Няма да дойде“ (`POST …/not-coming`), poll their boarding changes (`GET /events/:eventId/boarding/changes`, its coach only); substitute a participant (`POST …/participants/:registrationId/substitute`, after the exact search `POST /events/:eventId/substitution/lookup`) and complete a student's registration (`GET|PUT …/participants/:registrationId/completion`), for its passengers and on the coach only (`at: "coach"`). The role whose only permission this is („Придружител автобус“) is the one a coach's escorts are given. |
| `scoring:admin` | Phases and the event's current phase (`PUT /events/:eventId/current-phase`), criteria (incl. `PUT /events/:eventId/categories/:categoryId/criteria`), scoring config, jury assignments (`POST /events/:eventId/jury/assignments`, one or many at once; incl. `GET /judges`, `POST /judges`: a sign-in account with a generated password and the juror's role for a juror with none, and `POST /judges/import/preview` + `POST /judges/import`: many jurors from a CSV, new accounts made and every account given the juror's role), copying scoring setup, participant groups (and after a category's group-forming deadline the only one who changes them); make a category individual or group with its max group size and forming deadline (`PUT /events/:eventId/categories/:categoryId/grouping`); list, add and remove a person's additional participations (`GET|POST /events/:eventId/participants/:registrationId/participations`, `DELETE …/participations/:participationId`, one-of with `scoring:coordinator` and `events:admin`; list and add also with `accommodation:arrivals|admin`), and their changes since the last poll (`GET /events/:eventId/additional-categories/changes`, one-of with `scoring:coordinator` and `events:admin`); correct a juror's scores (`PUT /registrations/:registrationId/scores/jurors/:jurySubject`); open every category's scoring board (`GET /scoring/overview?eventId=`, `GET /events/:eventId/scoring-board`, and its changes since the last poll with the activity feed, `GET /events/:eventId/scoring-board/changes`); inserting automatic points from a CSV (`POST /events/:eventId/scores/import/preview` + `POST /events/:eventId/scores/import`); results of every category; the protocol export (`GET /protocols/sample-template`, `GET /events/:eventId/protocols/warnings`, `POST /events/:eventId/protocols`, one-of with `scoring:coordinator`); turn-in, and turning in a whole category or age group at once (`POST /events/:eventId/categories/:categoryId/turn-in`, `scoring:admin` only); certificates (`PATCH /registrations/:id/certificate`, `GET /events/:eventId/certificates/changes`). |
| `scoring:jury` | Create/update scores while the event runs (auto-saved drafts and finishing), only for criteria of the current phase or of no phase (a juror assigned to one phase: that phase's criteria and those of no phase, while it is current); correct one's own finished scores while the event runs (`PUT /registrations/:registrationId/my-scores`); open the scoring board of an assigned category of any assigned event (read-only outside the event's run); never marks work turned in (that stays with `scoring:turn-in`, `scoring:coordinator` and `scoring:admin`) and scores only turned-in work; results of **assigned categories only** (403 for others; `…/categories/:id/results`, `…/subcategories/:id/results`); the board's changes since the last poll for an assigned category (`GET /events/:eventId/scoring-board/changes`). Listed by `GET /judges`. |
| `scoring:coordinator` | Participant groups (`…/participant-groups/**`, `/registrations/:id/participant-group`), until the category's group-forming deadline; list, add and remove a person's additional participations (`GET|POST /events/:eventId/participants/:registrationId/participations`, `DELETE …/participations/:participationId`), and their changes since the last poll (`GET /events/:eventId/additional-categories/changes`); every category's scoring board, read-only and never scoring (`GET /scoring/overview`, `GET /events/:eventId/scoring-board`, `GET /events/:eventId/scoring-board/changes` with the activity feed); results of every category; the protocol export (`GET /protocols/sample-template`, `GET /events/:eventId/protocols/warnings`, `POST /events/:eventId/protocols`, one-of with `scoring:admin`); the turn-in roster and marker, and its changes since the last poll (`GET /events/:eventId/turn-ins/changes`). |
| `scoring:turn-in` | The participant list with the Turn-in group, the server-timestamped work-submission marker (`PATCH /registrations/:id/turn-in`), and its changes since the last poll (`GET /events/:eventId/turn-ins/changes`). |
| `scoring:certificates` | The participant list with the Certificates group, the certificate mark of a participation (`PATCH /registrations/:id/certificate`), and their changes since the last poll (`GET /events/:eventId/certificates/changes`). |
| `schedule:admin` | Edit the event's Schedule (`/events/:eventId/schedule/**` writes): entries, locations, visibility (`PATCH /events/:eventId/schedule`, `visible`) and the timeline lock (`timelineLocked`), copying entries from another event, reading the event's team for the Owner picker (`GET /events/:eventId/team`), and the admin read of the Locations with their usage (`GET /events/:eventId/schedule/locations`). Reading the Schedule, "Моите задачи", an entry's history and the Excel export needs no permission beyond any staff permission; the entries' notes are for `schedule:admin` and the event's team only, and Overlaps are shown to `schedule:admin` only. |
| `service:read-registrations` | M2M: read registrations (`GET /registrations/:id`, `GET /events/:eventId/registrations`). |
| `service:read-scores` | M2M: read results (`…/categories/:id/results`, `…/subcategories/:id/results`, also open to `scoring:admin|coordinator|jury`). |
| `service:read-accommodation` | M2M: read the participant list with the Basics, Travel and Accommodation groups. |
| `service:ingest-scores` | M2M: ingest automatic scores (Git Gate) (`POST /events/:eventId/scores/ingest`). |

(Reading events requires an authenticated principal — no special administrative permission is needed.)

Authentication is **global and default-deny**: one middleware verifies the
token once, then a gate rejects any route that is not on an explicit public
allowlist unless a principal was resolved (401). Permission-gated routes then
check the token's `scope` claim (`requireScopes(...)` — all of,
`requireAnyScope(...)` — one of) and self-registration uses `requireUser()`
(any user); the public catalog is reachable because it is on the allowlist. So
a newly-added route is protected unless it is deliberately listed as public.
All in `src/http/middleware/auth-middleware.ts` (`createAuthentication`,
`createAuthGate`, `requireScopes`, `requireAnyScope`, `requireUser`).

## 3. Roles → permission mapping

Only these need roles (participants need none):

| Role | Permissions |
|---|---|
| Организатор | `events:admin`, `system:admin`, `accommodation:admin`, `logistics:admin`, `scoring:admin`, `schedule:admin` |
| Организатор (изтриване) | Every permission of Организатор, plus `events:delete` |
| Админ настаняване | `accommodation:admin` |
| Рецепция | `accommodation:rooms` |
| Регистратура | `accommodation:arrivals` |
| Админ логистика | `logistics:admin` |
| Придружител автобус | `logistics:boarding` |
| Админ оценяване | `scoring:admin` |
| Жури | `scoring:jury` |
| Координатор | `scoring:coordinator` |
| Предадени работи | `scoring:turn-in` |
| Сертификати | `scoring:certificates` |
| Админ програма | `schedule:admin` |
| Service consumer (other microservice, M2M) | `service:read-registrations`, `service:read-scores`, `service:read-accommodation` |
| Git Gate (M2M) | `service:ingest-scores` |

The desk roles may be **shared accounts** (one login per desk, as the legacy
system used) or personal ones — nothing in the model assumes either, and
personal accounts give better audit trails, since every write is recorded in
the audit log with the acting subject (see "Audit trail" in
[architecture.md](./architecture.md)).

`bun run logto:permissions` (`scripts/setup-logto-permissions.ts`) creates
the permissions and these roles. Assign the roles in the Logto console. The
mapping lives in Logto, not in code;
the service checks permissions only, never role names.

Which backoffice screens each role opens is summarised for the people who
hand out the roles in [roles-and-screens.md](./roles-and-screens.md).

### Test accounts per role

`bun run logto:test-users --env <name>` (`scripts/create-test-users.ts`)
creates staff test accounts with these roles (run `logto:permissions` first;
`LOGTO_ROLE_PREFIX` is honoured). E-mails follow
`<key><NN>.<env>.test@example.org` — e.g. `jury01.staging.test@example.org` —
with keys `organizer`, `deleter` (Организатор (изтриване), 0 by default),
`accommodation`, `reception`, `registry`, `logistics`, `escort`, `scoring`,
`jury`, `coordinator`, `turnin`, `certificates`, `schedule`. Each account is named
after its role and number in Roman numerals: profile `givenName` „Жури“,
`familyName` „I“, display name „Жури I“. Options:

- `--org-id <id>` — also add every account to that Logto organization.
- `--count jury=10` (repeatable) — accounts per role; `--only jury,escort` —
  only these roles.
- `--vaultwarden` (plus optional `--url <login url>`) — also write a
  Bitwarden-JSON file to import into Vaultwarden.

Passwords are random. The credentials land in `backend/.test-users/<env>-users.csv`
(and `<env>-vaultwarden.json`), which is gitignored. Rerunning reuses existing
accounts (setting the name again) but **resets their passwords**, so the newest file is always the valid one.

### Permanent event deletion

`DELETE /events/:id` is deliberately **not** part of normal event management.
The route requires `events:delete`, while create/update and normal event
configuration remain under `events:admin`. The Logto role for deletion carries
the Организатор permissions plus `events:delete`; the ordinary Организатор role
must not receive it. The role's display name is a Logto-console choice — the
stable contract enforced by the application is the `events:delete` permission.

The deletion action is intentionally hidden from the events list and appears
only in an event's **Settings → Опасна зона** for a principal whose token has
`events:delete`. Before the API accepts the request, the caller must submit the
exact current event name and a trimmed deletion reason of 10–500 characters.
The backend checks both values itself; hiding the UI is only an additional
usability safeguard. The reason is not stored on any domain row, but the
request (including the typed name and reason) is recorded in the audit log
like every other successful write.

To configure another environment or a new deletion administrator in Logto:

1. Open **API resources** and select the registration API resource.
2. Ensure the `events:delete` permission exists.
3. Create or update a **User** role containing the Организатор permissions
   plus `events:delete`.
4. Assign that role only to approved people; do not add `events:delete` to the
   ordinary Организатор role.
5. Sign out and sign in again so the user's access token carries the updated
   permission.

The frontend requests `events:delete` with the other staff permissions
(`frontend/src/infrastructure/auth/logtoConfig.ts`), but a request does not
grant a permission: the Logto role assignment controls which permissions
appear in the token.

### Switching an environment from the old scopes

An environment set up before the permissions redesign has the old scopes
(`manage:events`, `manage:registrations`, `manage:scores`, `manage:turn-in`,
`manage:accommodation`, `manage:accommodation:rooms`, `manage:boarding`,
`manage:arrivals`, `read:*`, `write:scores:external`, `delete:events`). The
backend and the SPA only know the new names, so the switch happens at once,
between events:

1. **API resource:** create every permission in §2.
2. **Roles:** create the roles in §3. `bun run logto:permissions` does steps 1
   and 2 and the M2M roles of step 4 (it only adds; it never moves users or
   deletes anything).
3. **Staff:** move every user from the old role to the new one — Organizer /
   Admin → Организатор; the event-deletion role → Организатор (изтриване);
   Hotel reception → Рецепция; Admissioner → Регистратура; Bus staff →
   Придружител автобус (then assign each escort to a coach in
   `/logistics/:slug/buses`); Judge → Жури; Work-submission desk → Предадени
   работи. Give Админ настаняване / Админ логистика / Админ оценяване /
   Координатор / Сертификати to whoever does those jobs.
4. **M2M apps:** Service consumer → `service:read-registrations`,
   `service:read-scores`, `service:read-accommodation`; Git Gate →
   `service:ingest-scores`. A consumer that names scopes in its
   client-credentials call (`scope=…`) must switch to the new names in the
   same window.
5. **Deploy** backend and frontend together, and run the migrations
   (`bun run db:migrate`): they split transport payment (the old value
   becomes "paid on the bus") — later merged back into one status (0036/0037,
   the desks' advance payment kept where both were set) — add coach escorts, backfill arrival from the
   old `attended` flag and drop it.
6. **Sign out and in again:** old access tokens carry the old scopes until they
   expire.
7. **Delete** the old permissions and roles.

## 4. Applications

- **Frontend SPA** (Phase 5): a Single-Page App application running the
  Authorization Code + PKCE flow via the Logto SDK. It serves two apps on two
  domains, the portal (`portal.…`) and the backoffice (`backoffice.…`) — see
  `frontend/README.md` — so every origin gets its own `${origin}/callback`
  and `${origin}/account/link-callback` redirect URI, post sign-out URI and
  CORS origin: locally `http://portal.localhost:5180` and
  `http://backoffice.localhost:5180` (plus `:3000` for the co-shipped image),
  in production `https://portal.example.org` and `https://backoffice.example.org`.
  Grant it access to the API resource + scopes. The backend never sees
  credentials.
- **Machine-to-machine app** (this service): create a M2M application; put its id
  and secret in `LOGTO_M2M_CLIENT_ID`/`LOGTO_M2M_CLIENT_SECRET`. Grant it access
  to the **Logto Management API** (for the ParticipantDirectory and the
  empty-accounts listing of user profiles, creation times and role memberships;
  the team page's roles; giving the role „Придружител автобус“ to a coach's
  escorts and the juror's role to a new juror, `POST /api/users/:id/roles`;
  giving and taking roles on the team page and on „Потребители с роли“,
  `POST /api/users/:id/roles` and `DELETE /api/users/:id/roles/:roleId`;
  accounts made there, `POST /api/users`;
  creating accounts with a password for new Team members and jurors,
  `POST /api/users`). Sign-in with e-mail or phone and password must be on in
  the sign-in experience for those accounts to sign in. Only User roles that carry a
  permission of `LOGTO_API_RESOURCE` count as ours.
  It obtains its own token via the client-credentials grant at `${LOGTO_ENDPOINT}/oidc/token`.
  Other microservices that call this service's read endpoints use their **own**
  M2M apps, granted `service:read-registrations` / `service:read-scores` on this API resource.

### Consuming participant data (ownership)

Participant identity/profile is owned by Logto. This service reads it on demand
through the `ParticipantDirectory` port (Management API, M2M) and never stores it
as source of truth. Its `registrations` read endpoints return the `logto_subject`
reference only — they do **not** embed or proxy profile data. Consumers needing
participant details fetch them from Logto directly.

### Outbound access to other services (future)

Data owned by other microservices (teams, hotel rooms, …) is read over REST with
M2M auth through outbound ports (see `core/ports/services/outbound-service-directory.ts`),
never by reaching into another service's database. Concrete clients are added
when those services exist.

## 5. Social connectors (GitHub + Discord)

Configured entirely in Logto; the backend is unaffected (it only validates the
resulting tokens).

**GitHub**
1. GitHub → Settings → Developer settings → OAuth Apps → New OAuth App.
2. Authorization callback URL: `${LOGTO_ENDPOINT}/callback/<connector-id>`
   (Logto shows the exact value when you add the connector).
3. Copy Client ID + Client Secret.
4. Logto Console → Connectors → Social → add **GitHub**, paste credentials.

**Discord**
1. Discord Developer Portal → New Application → OAuth2.
2. Add redirect: `${LOGTO_ENDPOINT}/callback/<connector-id>`.
3. Copy Client ID + Client Secret; scopes `identify email`.
4. Logto Console → Connectors → Social → add **Discord**, paste credentials.

Enable both connectors in the sign-in experience. Password + GitHub + Discord are
then offered on Logto's hosted sign-in/register page.

## 6. Self-service account linking (Account API)

The SPA has a **“Свързани профили” (Linked accounts)** section at `/account` where
a signed-in user links/unlinks GitHub and Discord themselves, using Logto's
**Account API**. Prerequisites, in the Logto Console / SPA app:

- **Account API on.** Console → **Sign-in & account → Account center**: toggle
  **Enable Account API** and set field permissions:
  - **Edit:** **Email address**, **Phone number**, and **Social identities**.
    Email and phone changes use Logto's verification-code flow; social
    identities use the linking flow below.
  - **Read-only:** **Name**, **Profile** (given/middle/family name, birthdate,
    gender), **Username**, **Avatar**, and **Custom data**. Participants can't
    change their personal details themselves — corrections go through the
    organisers. This backend writes them with the Management API instead: the
    first registration fills in missing details (`PATCH /me/profile`, which
    refuses to change a set field and writes through Logto's merging
    `PATCH /api/users/:id/profile` — `PATCH /api/users/:id` would replace the
    whole profile), organisers may correct a registered participant's personal
    details with `PATCH /registrations/:id/profile`, `PUT /me/teacher-subject` stores
    `customData.teacherSubject`, and each registration mirrors the participant's
    5-digit code into `customData.participantCode` (best-effort; our database
    stays the source of truth).

  With any of these on **Edit**, a signed-in participant could change the field
  by calling the Account API (`PATCH /api/my-account`) directly with their own
  token, bypassing this backend.
  If Account API or social editing is off, the backend reports
  `available: false` and the SPA shows a “not enabled” notice instead of social
  link buttons.
- **`Identities` and `CustomData` user scopes.** The SPA requests
  `UserScope.Identities` and `UserScope.CustomData` (plus `Profile`, `Email`,
  `Phone`) — see `frontend/src/infrastructure/auth/logtoConfig.ts`. These are
  OIDC **user** scopes, not API-resource scopes, so they're not in the scope
  table above. The Account API is called with the **no-resource** access token
  (`getAccessToken()`), distinct from the registration API-resource token.
- **Redirect URI.** The social-link handshake returns to the SPA at
  `${origin}/account/link-callback` — add it to the SPA application's allowed
  redirect URIs alongside `${origin}/callback`.
- **Identity verification.** Linking/unlinking and changing an email or phone
  are *sensitive* changes: Logto requires the user to re-verify (password,
  email code, or SMS code) to mint a `logto-verification-id`. A new email or
  phone is then verified with a second code before it is bound. The code paths
  need working email/SMS connectors; the password path needs the user to have
  a password. The `/account` UI offers whichever methods the account supports.

### Why one read is proxied through this backend

The two operations split by CORS, so they hit Logto differently:

- **Discovery** — *is linking enabled, and which connectors exist?* Logto exposes
  this only on its `.well-known/{account-center,sign-in-exp}` endpoints, which are
  **same-origin only** (no CORS headers). A browser SPA on another origin can't
  read them. So this service reads them **server-to-server** and re-exposes the
  reduced result at **`GET /me/account/linking`** → `{ available, connectors }`
  (see `AccountCenterDirectory` + `me-routes.ts`). This is the one place the
  backend is involved; it holds no secrets (the well-known endpoints are public)
  and validates nothing new.
- **The sensitive calls** — verify identity, link, unlink — go **client → Logto
  directly**. That Account API surface (`/api/my-account`, `/api/verifications/*`)
  *is* CORS-enabled for first-party origins, so the browser can call it.

The client flow: read `GET /me/account/linking` (this backend) to render the
section → `POST /verifications/{password|verification-code}` (prove identity) →
`POST /verifications/social` (authorization URI, redirect to the provider) → on
return `POST /verifications/social/verify` then `POST /my-account/identities` with
the `logto-verification-id` header. Unlink is `DELETE /my-account/identities/:target`
with the same header. Everything after the first step is direct to Logto.

## How validation works here

`createLogtoTokenVerifier` (`src/infrastructure/auth/logto-token-verifier.ts`)
uses `jose` to fetch the JWKS and verify issuer/audience/expiry/signature,
resolving a token to a typed `Principal { type, subject, scopes, clientId }`.
The global `createAuthentication` middleware puts the principal on the request
context (invalid tokens are treated as anonymous), the default-deny gate blocks
non-public routes without one, and `requireScopes`/`requireUser` enforce
authorization. Invalid/missing/expired → 401; under-scoped or wrong principal
type → 403. Unhandled domain errors are mapped to their HTTP status by a single
`app.onError` handler in `src/http/create-app.ts` (which also logs them).
