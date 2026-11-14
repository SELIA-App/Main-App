# Architecture: modular monolith + M2M satellites

**Status:** Accepted · **Date:** 2026-07-02

This is an Architecture Decision Record. It states how this system is structured
and, just as importantly, how it is _not_ to be structured — so the decision is
not re-litigated every time a new event feature appears.

## Context

The product was originally imagined as a fleet of microservices (registration,
scoring, accommodation, team management, tests, …). In reality there is one
service — this backend — and a very small team (1–3 people). Scale is not the
bottleneck; **development speed, simplicity, and clean boundaries for future
event-category features are.**

The service is already a well-layered monolith: a Hono/Bun API that co-ships the
SPA, one Postgres database it owns, and Logto as the identity provider (source of
truth for participant profiles, read on demand — never stored here).

The one SPA serves **two apps on two domains**, told apart by the first label
of the host name: the **portal** (`portal.…`: registration, `/me`) for
participants and the **backoffice** (`backoffice.…`: the staff modules) — in
production `portal.example.org` and `backoffice.example.org`, locally
`portal.localhost:5180` and `backoffice.localhost:5180`. A host without either
label is redirected to the portal, and a path that belongs to the other app is
redirected to that app's start page (`SUBDOMAIN_CONFIGS` in
`frontend/src/ui/router.tsx`). The API is the same for both, under `/api` on
each domain.

## Decision

1. **Stay a modular monolith for the shared core.** Registration, events,
   categories, schools — and, as they are built, **scoring and accommodation** —
   live as modules _inside_ this service, sharing one database and real
   transactions. They are not split into separate deployables.

2. **The boundary that earns its keep is _data ownership_, not "core vs.
   satellite".** Registration, scoring, and accommodation are lifecycle stages
   over the _same_ participants and events; they belong together.

3. **Event-category-specific services live outside and are read-only clients of
   the core over M2M.** They own their own data and their own database, and call
   the core's read API with their own machine-to-machine credentials. They never
   touch the core database.

### The module-vs-service test

A capability becomes an external service **only if it passes all three**:

- **(a)** it owns data the core does not, **and**
- **(b)** it needs only _read_ access to core data, **and**
- **(c)** it can tolerate eventual consistency with the core.

A "git gate" for an IT event passes (owns repo/commit state; only reads
registrations). **Scoring and accommodation fail (b)/(c)** — they derive and
mutate state tightly bound to registrations — so they are modules, not services.
When in doubt, it's a module.

## Layering (enforced)

Dependencies point **inward only**:

```
http / repositories / infrastructure / services   (adapters — outermost)
     │  may import ▼
app  (use-cases: pure, dependency-injected functions)
     │  may import ▼
core (entities + ports: no framework, no I/O — innermost)
```

- **`core/`** — Zod entities and port interfaces (`core/ports/**`). No framework,
  no I/O. Imports nothing outward.
- **`app/`** — use-case functions (e.g. `createRegistrationFn`). Pure, receive
  ports via injected `Dependencies`. Import **only `core`** — never an adapter or
  a framework.
- **adapters** (`repositories/`, `infrastructure/`, `services/`) and **`http/`** —
  implement the ports and wire everything together. They may import inward.

This is enforced by `eslint.config.mjs` (`import/no-restricted-paths` for the
layer boundary, `no-restricted-imports` for frameworks). Run `bun run lint`. The
lint rule is the load-bearing part of this ADR: it keeps every module
_pre-shaped_ for extraction, because the seam is always a **port**, not a table.

## API surface & documentation

The HTTP surface is published as an **OpenAPI 3.1 document generated from the
routes themselves** — each route carries a `describeRoute(...)` annotation and its
request/response shapes are the Zod schemas from `core`, so the spec cannot drift
from the code. Served publicly under `/api`: `GET /api/openapi.json` (the
document) and `GET /api/docs` (Scalar UI). The annotation helpers and the few
doc-only response schemas live in `http/openapi/`. Treat the satellite-facing read
routes documented there as a published, additively-versioned contract (see below).

The Events module of the SPA (`events:admin`; `events:delete` also enters it, for the
danger zone on the settings page) is `/events` (the events list, create event)
and `/events/:eventSlug/…`: overview, `participants` (with `add-participant`),
`categories`, `transport` (the registration-form questions only; coaches live in
Logistics), `statistics`, `history` and `settings`, with the shared
event picker atop its side menu. `export` only redirects to the expanded
participant table (`participants?expanded={"v":2}`). The old `/admin` and `/admin/events/:slug/*`
URLs only redirect: to `/events`, `/system`, `/scoring`, `/accommodation/:slug/hotels`
(the event's hotel inventory, `accommodation:admin`) and `/accommodation/:slug/registry`
(the former admission page, removed).

The scoring module (`/scoring/:eventSlug/…` in the SPA, event chosen in the
shared picker, side navigation with one page per permission: `table` board (the event's own `/scoring/:eventSlug` redirects there, keeping the board's search; `?expanded=true` lets the table take the whole workspace), `ranking`, `awards` (admins and coordinators: per category, or one subcategory picked from a dropdown, the Top-N, or the first 10 places, from the results endpoints, with names, grade, school and city from the participant list, and a random-order mode for calling them up), `turn-in`, `groups`, `certificates`, `setup`, `jury`; the old `/admin/events/:slug/{scoring,jury,results,certificates}` URLs redirect) is driven by two reads. `GET /scoring/overview?eventId=` takes
the selected event — a juror may open any event they have a jury assignment in
(403 otherwise), an admin or coordinator any event — and returns its window
state (`startsAt ≤ now ≤ endsAt` is `active`), the event's short name and the
tabs (a juror's assignments; every category with criteria for `scoring:admin` /
`scoring:coordinator`), one per subcategory of a category that has them (a
group category stays one tab; a juror assigned to some subcategories only gets
just those). The `ranking` page uses the same tabs; `turn-in` and
`certificates` build the same split from the categories and their subcategories. `GET /events/:eventId/scoring-board?categoryId=
[&subcategoryId=]` lists every confirmed/waitlisted participant of the scope by
code and name (Logto given name, father's initial, family name — „Иван П. Петров“), whether their work is turned in,
whether the Registry recorded their arrival (`attended`; turned in without it
is flagged so the desk can check for a mix-up or a Substitution), the
caller's own scores, the jury average total and the overall total; in a
Top-N-only phase only the qualifiers. Admins and coordinators additionally get
per-criterion averages and every assigned or scoring juror's values, with the juror's display name (looked up per juror, so it shows even for someone who no longer holds the jury role); a
coordinator's board is read-only. A juror reads the board of their assigned
scopes at any time (`window` and `canScore` tell the SPA whether it is
read-only; a jury assignment counts only with `scoring:jury`, so someone
assigned without it cannot score — while the event runs `jurorRoleMissing` lets
the SPA show scoring as unavailable with the reason; `GET /events/:eventId/jury`
lists, beside the assignments, every assigned person with their name and
`isJuror`, so the Жури page can flag the ones without the role), but may write scores (`…/scores`, `…/scores/finish`) only while the
event runs (`ScoringWindowClosedError`, 409) and only for work turned in
(`WorkNotTurnedInError`). A juror never marks work turned in: that stays with
`PATCH /registrations/:id/turn-in` (turn-in desk, coordinators, `scoring:admin`;
the board offers it to `scoring:admin`). A juror's finished scores are locked
(`ScoresAlreadyFinishedError`) except for a correction: while the event runs, a
juror changes their own finished values, which stay finished, with `PUT
/registrations/:registrationId/my-scores` (`ScoresNotFinishedError` for a
draft). While a phase is current, a juror scores and corrects only that phase's
criteria and those of no phase; a juror assigned only to some phases gets
those phases' criteria and the criteria of no phase, which are theirs only
while one of their phases is current (`jurorCriteria`); the others are locked
(`ScoringPhaseLockedError`, 409), shown read-only in the scoring context
(`lockedCriteria`) and listed on the board (`lockedCriterionIds`, and
`lockedCriteria` with each one's phase name). Each locked criterion says
whether its phase is `upcoming` (ordered after the current one: not started
yet) or over, so the SPA tells a juror assigned to a later phase that scoring
opens when it becomes current, instead of calling it locked. The
juror's state and the examiner cap count only the open criteria
(`app/scoring/phaseLock.ts`). Organizers correct a juror's existing values in
any phase, keeping their draft/finished state, with `PUT
/registrations/:registrationId/scores/jurors/:jurySubject` at any time.

Participant groups are managed per category through
`GET|POST /events/:eventId/categories/:categoryId/participant-groups`,
`DELETE /participant-groups/:id` and `PATCH /registrations/:registrationId/participant-group`
(`scoring:admin` or `scoring:coordinator`). The list returns each group with its
members' registration ids, because membership is otherwise visible only in the
participant list's Admin group (`events:admin`).

**Group categories** ([ADR 0013](../../docs/adr/0013-group-scores-copied-to-every-member.md)).
A category is individual by default; `PUT /events/:eventId/categories/:categoryId/grouping`
(`scoring:admin`, `setCategoryGroupingFn`, migration `0032`: `categories.is_group`,
`max_group_size`, `group_forming_deadline`) makes it a group category, scored
by Participant group. The kind does not change once anything in the category
is turned in (`CategoryKindLockedError`), and a group category takes no
subcategory criteria or scoring settings (`GroupCategorySubcategorySettingsError`,
also on the criterion and config writes). The unit of turn-in and scoring is
resolved once (`app/scoring/scoringUnit.ts`): in a group category it is every
active member of the registration's group, and a registration without one is
refused (`NoParticipantGroupError`). Turn-in (`PATCH …/turn-in`) sets or clears the whole group, refuses while a member
is marked „Няма да дойде“, and does not clear a group with scores
(`GroupScoredError`). Each score write (`…/scores`, `…/scores/finish`,
`…/my-scores`, `…/scores/jurors/:jurySubject`) is written to every member alike,
in one unit of work, against the category-level criteria and settings; a juror
assigned to a subcategory scores the groups with a member in it. The board lists
one row per group (its first member by code stands for it, carrying `group` with
the members, and the latest change of any member), plus each member-less row
with `scoringBlocked: "no_group"`; a member marked „Няма да дойде“ makes it
`"member_not_coming"`. Results rank the group as a whole: members share their
total and place, Top-N counts groups (`computeCategoryResults`' `groupOf`),
`groups` lists them, and a group category has no subcategory results (409).
Membership (`assignRegistrationToGroupFn`, serializable) refuses someone marked
„Няма да дойде“, a full group, a group of another category, and, before the
category's forming deadline, a group that has turned in; after the deadline only
`scoring:admin` changes groups, any group, and creating or deleting a group
follows the same deadline. In a group category a member who leaves loses their
copy of the group's scores and its turn-in, and one who joins gets both.

**Scoring by participation** ([ADR 0014](../../docs/adr/0014-all-participations-in-one-table.md)).
A person may compete in several categories; inside scoring a registration is
always looked at through its participation in the category in question
(`participationIn(registration, categoryId)` in `core/entities/participation.ts`),
never through the main one (`mainParticipation` stays for display and logistics:
the participant list's display fields, statistics, Registry). Scores stay
keyed by registration and criterion; a criterion belongs to one category, so
nothing mixes. Consequences:

- The board, the results and the Top-N qualification list everyone who has a
  participation in the category, main or additional, each on one row; the
  turn-in, division and group on a row are that participation's.
  `…/scoring-board/changes` follows the same category (another category's
  turn-in does not stamp the row).
- The scoring unit is resolved from a participation
  (`scoringUnitOf(registration, categoryId, deps)`): in a group category its
  members are the active registrations whose participation in that category has
  the group. A category the person is not in is `NotInCategoryError` (409).
- Turn-in is per participation: `PATCH /registrations/:id/turn-in` takes an
  optional `categoryId` in the body (absent: the main participation); a group
  turns in together within its category only, and clearing looks only at that
  category's scores.
- `POST /events/:eventId/categories/:categoryId/turn-in` (`scoring:admin`,
  „Настройка“ → „Отбележи категория като предадена“) turns in a whole category,
  or one age group of an individual category, in one serializable transaction:
  every active participation in it whose person the Registry marked as arrived
  and who is not „Няма да дойде“; in a group category each group whose members
  all came, no one without a group. All or nothing (`turnInCategoryFn`): 409 if
  anything in it is turned in already, if no one is left, or if the number
  differs from the body's `count` (what the confirmation showed). The body also
  carries `categoryName` and `subcategoryName`, which the history shows as the
  object, with the age group and the count as its lines. There is no bulk clear.
- Jury scoring takes the category from the scored criteria (all of one
  category, else 400): `POST …/scores`, `PUT …/my-scores` and the organizer's
  correction. The calls without criteria (`GET …/scoring`, `GET …/my-scores`,
  `POST …/scores/finish`) take an optional query `categoryId`, absent meaning
  the main one. The assignment check and the turned-in gate use that category's
  participation.
- `PATCH /registrations/:registrationId/participant-group`: the group's own
  category selects the participation; someone with no participation in it is
  refused (409). To clear a group the body names `categoryId` (absent: the main
  one). Scores are copied and removed only for that category's criteria.
- External scores and the CSV import resolve the person through the criterion's
  (or requested) category's participation; a group's external id must belong to
  the criterion's category.
- „Няма да дойде“ applies to the person, so it blocks every group they are in.
- A substitution is refused (`SourceTurnedInError`) when any participation of
  the source is turned in. Changing the main category is refused (409) while the
  main participation is turned in or has scores; the turn-in is removed first.
- A group with a member marked „Няма да дойде“ gets no place in the results and
  is left out of the ranking's places (the others' places are computed without
  it); it still counts for Top-N. The `groups` entries of the results carry
  `awaitingFix` for it. It is derived from the attendance marks; nothing is
  stored. An individual marked after being scored stays ranked.
- The participant list's Turn-in group and `GET /events/:eventId/turn-ins/changes`
  carry `participations` (every participation, main first: `id`, `isMain`,
  `categoryId`, `subcategoryId`, `participantGroup`, `turnedInAt`); the flat
  fields describe the main one.

The open board stays current by polling, like the desks (see "Live changes
on the desks"): every 10 s it asks `GET /events/:eventId/scoring-board/changes?
categoryId=[&subcategoryId=][&since=]` (same permissions and scope checks as
the board) for the participants of the scope whose registration, arrival or
any score was stamped after `since` less the 10 s overlap, each exactly as the
board lists it for the caller, and `removed`: registrations of the scope
changed since then that the board no longer lists. The client puts the rows in
place and highlights those that differ; a row it lacks or one now removed
reloads the board. For admins and coordinators the answer also carries
`activity` — who saved a draft, finished, marked work turned in (a juror or the
desk) or corrected a juror's scores, on the listed participants, since `since`
— for the „Активност на живо“ feed. The REST writes record these after they
commit (`ScoringChangeNotifier.scoringChanged`) in a process-local log kept
for 10 minutes (`infrastructure/cache/scoring-activity-log.ts`); a restart
only empties the feed. There is no presence of who is scoring right now.

An event's **slug** (the `/events/<slug>` segment of the SPA's Events module,
the `/me/<slug>` and `/me/<slug>/schedule` pages of the participant portal, and
the `idOrSlug` of the public routes below; `GET /events/:id` also accepts the
slug in place of the id and, like `GET /events`, gives a caller without any
backoffice permission only an `open` event — any other status is a 404) is chosen by the admin — the SPA pre-fills it
from the short name, by convention `година-тип` (e.g. `2026-spring`). `POST
/events` requires it and `PATCH /events/:id` changes it only when sent;
renaming an event keeps it. `eventSlugSchema` (core) allows lowercase Latin
letters, digits and single inner hyphens, never a UUID shape; a slug another
event uses is a 409. Old slugs are not kept, so changing one breaks existing
links.

An event's **short name** (`shortName`, ≤10 characters after trimming) is the
label for tight spots — today only the accommodation console's top bar. `POST
/events` requires it; `PATCH /events/:id` changes it only when sent and cannot
blank it. Migration `0018` gave existing events the first 10 characters of
their name.

Destructive event deletion is an explicit authorization exception: normal event
administration uses `events:admin`, while `DELETE /events/:id` requires the
separate `events:delete` permission. Its request body is validated by the same core
Zod schema that documents the OpenAPI operation, requiring the exact event name
and a 10–500 character deletion reason. The use case re-checks the confirmation
against the stored event inside a serializable transaction before deleting.

`GET /events/:idOrSlug/statistics` is public and is the only endpoint that
exposes registration rows without a token. Its counts (summary, by role, by
settlement, by category) include only confirmed registrations; its participant
rows list all registrations (including waitlisted and cancelled ones, marked
with `isConfirmed: false`). It counts bus drivers as chaperones. A participant
who cancelled and registered again appears once: only their most recently
created registration is counted and listed.

*Additional categories in the statistics.* A category with `hiddenFromPublic`
is left out entirely (its entry, its divisions, and its name in the participant
rows' `category`). A category that is not hidden shows the confirmed people with
a participation in it, main or additional, so a visible additional category has
its own `total`; its divisions are listed like grade groups, counted by the
participation's division. Only students count in a main category (as before); an
additional category counts anyone with a participation, teachers and directors
included. `summary.totalParticipants`, `schoolCount`, `settlementCount`,
`byRole` and `bySettlement` are built from the registrations, one per person, and
never from participations, so a person in several categories counts once and a
teacher in an additional category is only in that category's `total`, never in the
students' figure. The internal Статистика page does not call this endpoint; it
computes its numbers from the participant list (hidden categories included) and
adds a line per additional category (`ui/lib/additionalCategoryStats.ts`).

`GET /events/:idOrSlug/confirmed-count` is the public, aggregate-only
counterpart: it returns just `{ confirmedCount }` (registrations with status
`confirmed`, every role) for the contest website's per-page counter. It never
touches Logto, keeps the count in memory for 30s per event, and lets browsers
cache it for 60s (`Cache-Control: public, max-age=60`).

`GET /accounts/empty` lists Logto accounts with no registration for any event.
A subject is considered registered if it appears as either the participant or
guardian subject on any registration, including cancelled registrations. Accounts
holding at least one Logto user role are excluded as staff. The result includes
the account's Logto creation time and basic contact/name fields; filtering is
client-side in the admin SPA and access requires `system:admin`.

„Потребители с роли“ (`/system/users`, `RoleAccountsPage`;
[ADR 0010](../../docs/adr/0010-roles-are-given-from-the-backoffice.md)) gives
and takes any of our roles, all `system:admin` (`http/routes/account-routes.ts`,
`app/shared/roleFns.ts`):

| Route | |
|---|---|
| `GET /accounts/with-roles` | Every holder of a role of ours (from `listRoles`), with their roles; by name; `{ accounts }` |
| `GET /accounts/roles` | Our roles by name, all `grantable`; `{ roles }` |
| `GET /accounts/search?q=` (≥ 3 characters) | Any accounts by name, username, e-mail or phone, at most 20, each with its roles of ours |
| `POST /accounts` | `createSignInAccountFn` (see "New sign-in accounts"), no role; 201 `{ credentials }`; only the names of the body are kept in the audit trail |
| `PATCH /accounts/:subject/names` `{ givenName, familyName }` | `renameAccountFn`: sets both names in the Logto profile and the display name made of them (a middle name kept between them); one's own account too; 404 for an unknown account; returns `{ account }` with its roles |
| `PATCH /accounts/:subject/roles` `{ add, remove }` | `changeRolesFn` with every role allowed (still not one's own account); returns `{ account }` with its roles |

The SPA lists the holders (search, „Роля“ filter, `RoleBadge` chips, the
pencil opening `RolesSheet`). „Добави“ searches any account and opens its
roles; „Създай профил“ there opens `NewAccountDialog`, and once its password is
handed over the new account's roles open.

„Служебни декларации“ (`/system/work-declarations`, `WorkDeclarationsPage`;
terms in [GLOSSARY.md](../../GLOSSARY.md)) keeps the Work declarations people
sign because they work on our contests and every signing of them, recorded by
staff from the paper. They belong to no event. Code:
`core/entities/work-declaration.ts`, `app/work-declaration/workDeclarationFns.ts`,
`repositories/work-declaration-repository.ts`,
`http/routes/work-declaration-routes.ts`, migration `0038_work_declarations`.

**Entities.** `work_declarations` (`name` unique, `description`,
`validity_days` — null: never expires — and `archived_at`) and
`work_declaration_signatures` (`declaration_id` → restrict, `subject`,
`signed_on` date, `recorded_by`; unique on declaration, subject and date). A new
signing is a new row; for one person and one declaration the one with the
latest `signed_on` is `current`, the others are history. Validity is computed,
never stored: a signature is valid through `signed_on + validity_days - 1`
(`validUntilOf`), so changing the term moves every signature already recorded.
Today is the Europe/Sofia date; with 14 days or fewer left
(`WORK_DECLARATION_EXPIRING_SOON_DAYS`) it is `expiring_soon`, past its last
day `expired`. A signature is `active` when it is current, not expired, and
its declaration is not archived.

All routes are `system:admin`; the writes run serializable:

| Route | |
|---|---|
| `GET /work-declarations` | Every declaration, archived last, each by name, with `counts` of people whose current signature is `valid`, `expiringSoon` or `expired`; `{ declarations }` |
| `POST /work-declarations` `{ name, description?, validityDays? }` | 201 `{ declaration }`; 409 for a name in use |
| `PATCH /work-declarations/:id` `{ name?, description?, validityDays?, archived? }` | `archived: true` sets `archived_at` (it can no longer be signed), `false` clears it; 404, 409 for a name in use |
| `DELETE /work-declarations/:id` | 204; 409 `WorkDeclarationInUseError` once anyone signed it (archive it instead) |
| `GET /work-declarations/signers` | Every account with a signature, by name, with all of its signatures newest first (`validUntil`, `status`, `current`, `active`); `{ signers }` |
| `POST /work-declaration-signatures` `{ declarationId, declarationName, subject, signedOn }` | 201 `{ signature }`; the name is there for the audit trail; 400 for a date in the future or an unknown account, 404 for an unknown declaration or a name that is not its own, 409 for an archived one or a date already recorded for that person and declaration |
| `PATCH /work-declaration-signatures/:id` `{ signedOn }` | Corrects the date, same rules; `{ signature }` |
| `DELETE /work-declaration-signatures/:id` | 204; for a signature recorded by mistake |

The Event team page shows each member's active declarations
(`workDeclarations` in `GET /events/:eventId/team`), read only. The history
names a declaration by its name and a signature as `person · declaration`.

`GET /logto-notifications` (`system:admin`) is the System screen „Известия от
Logto“: a read-only proxy to the webhooks-handler service's `GET /audit-log`
(port `LogtoNotificationLog`, adapter `infrastructure/logto/notification-log.ts`,
configured by `LOGTO_CONNECTORS_URL` + `LOGTO_CONNECTORS_TOKEN`). It returns one
page (`page`, 1-based; `size`, up to 100, default 50) of the entries matching every
given filter, newest first, with `total` matches across all pages. The filters are
passed through to the service: `surface`, `handler`, `trigger`, `outcome`
(the last three repeatable, matching any value), `from` (inclusive) / `to`
(exclusive), and `q` (3+ characters: e-mail, phone or Logto user id). A phone-like
`q` is reduced to digits (the service stores phones as digits). Each entry gets
the user's Logto display name (`userName`, null if unresolvable). The SPA loads
further pages as the table is scrolled. Not configured → 503; service failure or
malformed answer → 502.

Every screen that lists an event's participants reads one endpoint,
`GET /events/:eventId/participants` (`listParticipantsFn`). It returns Basics
(with `shortName`, the three names with the father's name as an initial —
„Иван П. Петров“ — that the scoring screens show, built by the same
`abbreviatedFullName` as the scoring board) plus the field groups the caller's permissions unlock — Travel, Accommodation,
Personal, Certificates (with rank and laureate computed server-side from the
category results, and attendance from the Registry's arrival), Turn-in, Admin — as defined in
`core/entities/participant-list.ts` and
[ADR 0002](../../docs/adr/0002-one-participant-list-with-field-groups.md); the
access table is in [logto-setup.md](./logto-setup.md). It replaced the
accommodation projection (`GET /events/:eventId/accommodation/participants`)
and the turn-in roster (`GET /events/:eventId/turn-ins`); the SPA's gateways
adapt its rows to the shapes those screens read.

The expanded participant table
([ADR 0008](../../docs/adr/0008-shareable-expanded-participant-table.md))
filters, sorts and groups these rows in the browser and exports exactly what it
shows: CSV is written in the browser; for XLSX the SPA posts the laid-out table
(columns, rows, group headings with counts and "Да" totals, overall totals) to
`POST /events/:eventId/export/participant-table` (`exportParticipantTableFn`,
same permissions as the list), which renders it with `exceljs` and adds no data.

Staff register a participant on the spot with `POST /events/:eventId/participants`
(`createParticipantByStaffFn`; `events:admin`, `accommodation:admin` or
`accommodation:rooms` — the Registry desk substitutes instead, and the SPA shows
„Добави участник“ and the Registry's CSV export on `Регистратура` only to the
accommodation admin). The
account is found by exact e-mail or phone (`POST …/participants/lookup`),
otherwise created in Logto; an existing complete profile is never overwritten.
The confirmed registration, the optional arrival and the two desk payment fields
commit in one serializable transaction; arrival needs
`accommodation:arrivals|admin` and each payment field its own permission, both
checked before Logto is touched. A registration's status has its own route,
`PATCH /registrations/:id/status` (`events:admin` or `accommodation:admin`); the
form-field edit `PATCH /registrations/:id` is open to the three desks too
and runs in a transaction because switching
`transportationType` to `personal` deletes the coach assignment. No staff route
changes phone or e-mail or sets `attended`: arrival is recorded once, at the
Registry (`participant_logistics.arrived_at`), and `attended` is derived from it
wherever it is read (the participant's status track on `/me/registrations` and
`GET /events/:eventId/registrations/me` and the participant list's admin group). Migration `0025` backfills `arrived_at` for
every registration that had `attended = true` and no arrival (idempotent, never
overwrites an arrival), then `0026` drops `registrations.attended`.

A **Substitution** ([ADR 0011](../../docs/adr/0011-coach-substitution-is-recorded-first-completed-later.md))
puts a newcomer in an absent student's place with
`POST /events/:eventId/participants/:registrationId/substitute`
(`substituteParticipantFn`; `logistics:boarding` on the coach they escort,
`logistics:admin`, `accommodation:arrivals|admin`, `events:admin`). The newcomer is
found first by one exact e-mail, phone, 5-digit participant code or Logto ID
(`POST /events/:eventId/substitution/lookup`, read-only, never a partial match),
or added with only an e-mail, a phone and two names; a found account without
its two names gets them in the same request. `at: "coach"` needs the coach
the screen saw (409 otherwise) and the newcomer counts as boarded; the rest of the
registration waits. `at: "registry"` (only `accommodation:arrivals|admin` and
`events:admin`) carries the completion, works without a coach, and the newcomer
counts as arrived. A source who has turned in (`turnedInAt` set) is refused with 409 until the
turn-in is removed (checked before and again inside the transaction). The source is cancelled (`cancelled_by_admin`) with the snapshot
metadata (`bus:none|none` when there was no coach); the newcomer keeps its payments,
transport, accommodation, invoice details, travel group and coach (pinned), never
its T-shirt, diet or parent. The completion
(`GET|PUT /events/:eventId/participants/:registrationId/completion`, same
permissions, an escort only for their coach) asks the profile's middle name,
birthdate and gender only where Logto has none and never overwrites them, then
the category and grade (the subcategory follows from the grade), T-shirt, diet
(with Organised accommodation), parent and companion, with the Portal's rules.
The participant list's `travel.incomplete` marks an Incomplete registration (or
any student with no parent phone) as „Недовършена регистрация“.

Organisers (`events:admin`) and the accommodation desks may correct a registered participant's
given, middle and family name, birthdate, and gender via
`PATCH /registrations/:id/profile`. The registration identifies the Logto
subject; the profile remains in Logto and no local profile copy is written.

The admin scoring page inserts automatic points from a CSV
(„Вмъкване на автоматични точки“) through `POST /events/:eventId/scores/import`
(`scoring:admin`). The browser parses the file and sends, for every data row in
file order, only the chosen participant-code and points columns as typed, plus
the picked automatic criteria — at most one per category, never in a group
category. Each row's code is looked up among the event's registrations and the
row lands on the picked criterion of the one picked category the person takes
part in. `POST /events/:eventId/scores/import/preview` runs the same check
without writing (and is not audited): errors (a code repeated in the file, a row
without a code or with invalid points or more than two decimals, an unknown
code, a person in two picked categories, a cancelled registration, „Няма да
дойде“, points above the maximum; a missing turn-in is not one) block the import, and the import
itself refuses (400) while any remain; warnings (codes outside the picked
categories, participants of a picked category missing from the file unless
marked „Няма да дойде“) do not. The check also
counts, per criterion, how many points will be written and how many replace
earlier automatic points. Writing replaces prior automatic points for the
criterion. Points may be inserted before the turn-in: the scoring board shows
them at once, the ranking and protocols once the work is turned in.

### Audit trail

Every **successful, authenticated write request** (`POST`/`PUT`/`PATCH`/`DELETE`
returning < 400) is appended to the `audit_log` table by one global middleware
(`http/middleware/audit-middleware.ts`, applied right after authentication in
`create-app.ts`). Like the auth gate it is **default-on**: a new route is audited
without opting in. An entry holds the actor (Logto subject + `user`/`service`),
method, matched route pattern, path params, response status, the event and
registration it concerns (from the path, or looked up for `PATCH
/registrations/:id` and `/rooms/:roomId…`), and the request body — i.e. the new
value, so a field's previous value is the previous entry for the same target.

- **Self-service bodies are not retained** (`/events/:eventId/registrations/me`, `/me/*`): the fact and the actor are
  recorded, while the profile or enrollment payload is not. Staff profile corrections
  (`PATCH /registrations/:id/profile`) retain the request body with the changed fields.
- **A participant registered at a desk** (`POST /events/:eventId/participants`)
  is recorded without its body — names, birthdate, e-mail and phone go to Logto,
  not into the audit table. The account lookups (`…/participants/lookup`,
  `…/substitution/lookup`) are read-only and not recorded.
- **A new account for a Team member or a juror** (`POST …/team/accounts`,
  `POST /judges`) keeps only `givenName` and `familyName` of its body, so the
  history can name it; the e-mail and phone go to Logto only. Jurors added
  from a CSV (`POST /judges/import`) keep only each new account's two names
  and the ids of the existing ones; the check before it
  (`POST /judges/import/preview`) is not recorded.
- **The expanded table's Excel export** (`POST …/export/participant-table`)
  is recorded without its body, which holds the exported participants' data.
- Compute-only POSTs (`…/placement-preview`, `…/scores/import/preview`) are not recorded; bodies over
  16 KB are stored as `{ truncated, bytes }`.
- A write whose handler sets `auditSkip` on the context because it changed
  nothing is not recorded — the jury draft auto-save
  (`POST /registrations/:registrationId/scores`) does this when every value is
  already stored, so the trail only holds real score changes.
- The table has **no foreign keys** so entries outlive the rows they describe.
- Recording happens after the handler; a failed insert is logged and swallowed
  (the change is already committed), so the trail is best-effort, not
  transactional.

Read it via `GET /audit-log` (`system:admin`, or `events:admin` with an `eventId` filter), newest first, filterable by
`eventId`, `noEvent=true` (entries that belong to no event: schools, event
types, the hotel catalog), `module` (`events`, `system`, `accommodation`,
`logistics`, `scoring`, `schedule`, `self_service`), `registrationId`, `actorSubject`,
`action` (`METHOD route`, repeatable — any of them matches) and a `from`
(inclusive) / `to` (exclusive) period, paged with `before`. `GET
/audit-log/actors` (same scope) lists the distinct actors (optionally of one
`eventId`) for the actor filter. The global view (no `eventId`) is
`system:admin` only and is the SPA's `/system/history`; the per-event one
shares its component.

Everything a viewer needs to read an entry is resolved by the server at read
time, never stored, and in batches per page (one query per kind of row, not per
entry): the actor's name (from Logto), `eventName`, `module` and `objectName`
(with the same names one by one in `objects`, which the history collapses to
the first name and a „+N“ chip when a write changed several things),
and for a write whose body lists several things one readable line per thing
(`objectDetails`: each jury assignment as „juror → category · subcategory ·
phase“, each juror added from a CSV as a new or existing account).
The catalog `app/audit/auditActions.ts` is the one place that maps every
audited `METHOD route` to its module and to what it changed: a path parameter
(`/schools/:id` → the school), an id in the body (`POST /events/:eventId/hotels`
→ the catalog hotel; a list of ids, like the accounts added by
`POST /events/:eventId/team`, names them all, comma-separated, as does an id
taken from each item of a list, like the jurors of
`POST /events/:eventId/jury/assignments`), or a name typed into a create's body (`POST /schools` →
`fullName`; a new account's given and family name). A participant is shown as
`code · name`, a room as `hotel · label`, a Schedule entry as
`12.11.2026 · 09:30 · title` and a Schedule day as its date. The history labels
a hide/show write by its body's `hidden` (Скриване … / Показване …), while the
action filter keeps one option for both.
A row deleted since (or a write with no single object, like an export or an
import) has no `objectName`. A test fails when a mutating route is missing
from the catalog, so a new route has to choose its module.

### Deletion Guards & Relational Integrity (409 Conflict)

To prevent accidental data destruction and orphaned records, all deletion and
destructive modification operations enforce pre-flight dependency guards that
throw domain errors mapped to HTTP `409 Conflict`:

1. **Events (`deleteEventFn`)**: Cannot be deleted if any registrations exist
   (`EventHasRegistrationsError`). Only empty events (0 participants) can be
   deleted, requiring the `events:delete` permission, exact name matching, and a 10–500
   character justification reason.
2. **Categories (`deleteCategoryFn`)**: Cannot be deleted if participations
   (cancelled registrations' included) exist (`CategoryHasRegistrationsError`).
3. **Subcategories (`deleteSubcategoryFn`, `updateSubcategoryFn`)**: Cannot be
   deleted if participations exist (`SubcategoryHasRegistrationsError`). Grade
   brackets (`minGrade`, `maxGrade`) cannot be altered if existing registrations
   fall outside the proposed range.
4. **Scoring Criteria (`updateCategoryFn`, `updateCriterionFn`, `deleteCriterionFn`, `syncEventCategoryCriteriaFn`)**:
   Cannot be deleted or removed from a category template if scores exist
   (`CriterionHasScoresError`). The maximum score (`maxPoints`) cannot be
   altered once scores have been recorded by jury or external systems. A jury
   value (a juror's own or an organizer's correction) is 0…`maxPoints` with at
   most one decimal (`app/scoring/pointsPrecision.ts`); the category's stored
   `pointStep` no longer bounds it and is not shown in Настройка.
   A criterion name is unique within a category and age group, across phases,
   ignoring case and surrounding spaces: the unique index `criteria_name_unique`
   on `(event_id, category_id, subcategory_id, lower(btrim(name)))`, `NULLS NOT
   DISTINCT` (Postgres 15+). A duplicate is a 409 (`CriterionNameTakenError`),
   raised in one place, the criterion repository, from the index violation;
   `syncCriteriaFn` also checks the template up front.
5. **Phases (`deletePhaseFn`)**: Cannot be deleted if any criteria in the phase
   have recorded scores (`PhaseHasScoresError`).
   Jury assignments may target one phase; a null phase covers all phases. A
   phase's juror also scores the criteria of no phase, while that phase is
   current.
   The shared staff event picker (`GET /admin/events`, any staff permission)
   lists every event, except for a caller whose only staff permission is
   `scoring:jury`: that juror gets just the events with a jury assignment for
   them (`listEventsFn`).
   Deleting an unused phase also removes its phase-specific jury assignments so
   their scope cannot accidentally broaden to all phases.
   When the selected current phase is flagged `topNOnly`, only the tie-inclusive
   Top-N from the preceding phases can be scored. That qualification set is
   frozen against scores from the current and later phases: those scores may
   reorder qualifiers, but cannot add or remove participants. Judge queues,
   direct scoring access, and results all use the same qualification rule.
   A division advances on its own, also when the Top-N is set only for the
   whole category; a group category advances as a whole.
   Places skip after a tie (1, 1, 3; ADR 0016) and in a group category count
   groups, not members. While the frozen Top-N applies, those not qualified are
   still ranked: for them only the null-phase criteria and those of the phases
   before the Top-N-only phase are required (the engine's
   `nonQualifiedCriterionIds`, from `getTopNQualification`'s `criterionIds`),
   so their result can become official, and they are placed after all the
   qualified, the places continuing. Top-N membership itself is by total,
   tie-inclusive, and does not change.
   A participation also carries a nullable `turnedInAt` timestamp (and who set
   it, `turnedInBySubject`). Staff with the
   `scoring:turn-in`, `scoring:coordinator` or `scoring:admin` permission read the Turn-in group of the participant list
   (`GET /events/:eventId/participants`) and set or clear the marker through
   `PATCH /registrations/:id/turn-in`; the server records the current time when
   it is enabled. Neither `events:admin` nor `scoring:jury` grants this
   write. The SPA's „Предадени работи“ (`TurnInPage`) lists only registrations
   with a category, a tab per category plus „Всички“ (on a phone a „Категория“
   dropdown instead, and cards instead of the table). A mark shows at once
   (optimistic) and the list is not reloaded after it; what other desks mark
   comes from polling `GET /events/:eventId/turn-ins/changes` (see "Live
   changes on the desks"). Until it is set, a
   registration is excluded from judge queues, direct jury and automatic
   scoring, Top-N qualification, and results.
   The category and subcategory results are open to `scoring:admin`,
   `scoring:coordinator` and `service:read-scores` for every category, and to
   `scoring:jury` only for categories they have a jury assignment in (403
   `ScoringAccessError` otherwise).
   Results and CSV still include every turned-in participant, ordered with the
   frozen Top-N block first and all remaining participants afterward, each
   block by place, those without a place (pending) last.
   An event may also select a nullable `currentPhaseId`; this is an
   administrator-set configuration value and does not yet gate scoring. It is
   switched with `PUT /events/:eventId/current-phase` (`scoring:admin`, the
   scoring Setup page); `PATCH /events/:id` (`events:admin`) no longer accepts it.
6. **Accommodations & Rooms (`removeEventHotelFn`, `deleteRoomFn`)**: Cannot be
   deleted if occupants are assigned or travel groups are placed
   (`InventoryInUseError`).
7. **Buses (`deleteBusFn`)**: Cannot be deleted if passengers are assigned
   (`InventoryInUseError`).
8. **Participant Groups (`deleteParticipantGroupFn`)**: Cannot be deleted if
   members are assigned, i.e. a participation points at it (`GroupHasMembersError`).

Event creation and category lifecycle: creating an event with an event type
atomically copies its categories and subcategories (grade groups) into event-owned
rows within the same UnitOfWork transaction, alongside accommodation defaults;
the category settings (group settings, „само допълнителна“, hidden from public,
allowed roles, required category) are copied with them.
After creation, the event configuration is completely independent of the event
type template, and `eventTypeId` is immutable (cannot be modified via update).
All events own their category configuration directly.

### Registration cancellation and history

A registration row represents one attempt to enter an event. Cancelling it keeps
the row and sets its status to `cancelled_by_participant` or
`cancelled_by_admin`, along with the optional/required reason, timestamp, and
acting Logto subject. Participants must supply a reason; administrators may
leave it blank. Participant cancellation is available only while the
registration period is open. Cancelled rows are immutable history and cannot be
reactivated through the admin edit endpoint.

The unique indexes on `(event_id, logto_subject)` and `(event_id, code)` apply
only to active rows (`confirmed` and `waitlisted`). This permits a participant to
submit a fresh registration after cancelling their own previous registration;
the new attempt receives a new registration ID while the old row remains in the
admin roster. An administrator-cancelled registration blocks future attempts
for that participant and event in the registration use case. The admin
participant projection includes both current and cancelled attempts.

### Registrations and participations

Data model. A **registration** is one person's place in one event (the
`registrations` table: identity, role, school, guardian, transport, payment,
status). What belongs to the person's *work* lives on a **participation**
(`participations`, `core/entities/participation.ts`): the category, the grade
bracket (`subcategoryId`), the Participant group, the turn-in (`turnedInAt`, and
`turnedInBySubject`, the account that recorded it) and `certificateStatus`.
Every registration has exactly one **main** participation (`isMain`), possibly
without a category (a non-student, or a substitute before completion). Any
number of **additional** participations follow (one row per
`(registration, category)`, enforced by a unique index); they are added by
staff on site, never offered at registration. `categories` carries the settings
`additional_only`, `hidden_from_public`, `allowed_roles` and
`requires_category_id` (see below); `category_labels` holds a category's labels
(see **Labels** below). The scoring readers (board, ranking, turn-in, groups) still look at
the main participation only, so until they move to participations an additional
one exists without being scored.

**Category settings** (`Category` entity, `PATCH /categories/:id` and, with the
labels in the same transaction, the two `POST …/categories` that create one,
`events:admin`, templates `system:admin`):
`additionalOnly` („Само допълнителна“), `hiddenFromPublic` (stored; nothing hides
it yet), `allowedRoles` (null: no restriction; otherwise at least one role) and
`requiresCategoryId`. A required category must be another category of the same
event; for a template (an event type's category) it must be another template of
the same event type, so it can be remapped when the template is copied. It
cannot be the category itself and the requirements cannot form a circle
(`InvalidRequiredCategoryError`, 400).

**„Само допълнителна“ is enforced on the server** by one shared check,
`assertMainCategoryAllowed` / `assertMainCategoryIdAllowedFn`
(`app/category/mainCategoryRule.ts`), run by every writer of a main category:
`createRegistrationFn`, `createParticipantByStaffFn`, `updateRegistrationFn`,
`updateMyRegistrationFn`, and completion and substitution (`resolveCompletion`,
used by `prepareCompletionFn` and `substituteParticipantFn`). It fails with
`AdditionalOnlyCategoryError` (400). A category the main participation already
has is not rejected, so an unrelated edit of a registration holding such a legacy
value passes. Setting `additionalOnly` on a category does not touch existing main
participations in it.

**Labels** („Етикети“; `category_labels`, `CategoryLabelRepository`). A category
may have an ordered list of labels (`name` unique within the category, `sortOrder`);
a participant picks one at registration and the jury then forms groups across them
(game-dev: design or concept, teams of up to 5 from both). A label has **no effect
on ranking** and appears in no ranking, results, awards or export response.

- `Category` responses (`categoryWithCriteriaSchema`: `GET /events/:eventId/categories`,
  `GET /event-types/:typeId/categories`, create, `PATCH /categories/:id`) carry
  `labels: [{ id, name, sortOrder }]`, ordered; they are loaded in one batched read
  for all the categories (`loadCriteriaForCategoriesFn`), so the registration form
  needs no extra route.
- `PUT /categories/:id/labels` (`events:admin`; event categories and templates alike)
  takes `{ labels: [{ id?, name }] }`, the whole list in its order: an entry with an
  `id` renames and moves that label, one without adds one, a label left out is
  removed. One serializable unit of work (`setCategoryLabelsFn`). Names are trimmed,
  non-empty, at most 60 characters and unique within the category (case aside), at
  most 20 labels (400); an `id` that is not the category's (400); removing a label
  that some participation has chosen is refused with 409
  (`CategoryLabelInUseError`, „Етикет „…“ е избран от участници и не може да бъде
  премахнат“). Two labels may swap names in one save. In the audit catalog (module
  `events`).
- `categoryLabelId` is a field of the **main** participation (`participations.category_label_id`),
  in the registration inputs next to `categoryId` and `subcategoryId`, on the flat
  registration response, and in the completion body. **One shared rule**,
  `assertMainLabelAllowed` / `assertMainLabelIdAllowedFn`
  (`app/category/categoryLabelRule.ts`), is run by every writer of a main category:
  `createRegistrationFn`, `createParticipantByStaffFn`, `updateRegistrationFn`,
  `updateMyRegistrationFn` (both through `resolveMainLabelChangeFn`), and completion
  and substitution (`resolveCompletion`). If the category has labels, one of **its**
  labels is required (`CategoryLabelRequiredError`); a label of another category
  is refused (`ForeignCategoryLabelError`); if the category has none, or there is
  no category, the label must be empty (`CategoryHasNoLabelsError`); all 400 with
  a Bulgarian message. In an edit, when the category changes the label must be
  re-given (the old one is dropped, so a category with labels refuses an edit
  that gives none); an edit touching neither the category nor the label is not
  checked, so a person who registered before labels were added to their category
  can still be edited.
- **Substitution** copies no label: the newcomer has none until completion, which
  asks for one when the category has labels.
- **Copying**: event creation from a template copies the template's labels to the
  event's own category; `copyScoringConfigFn` gives each matched category the
  source's labels **by name** (`copyCategoryLabelsFn`): a label the target has keeps
  its id and takes the source's position, a missing one is added, one the source
  lacks is deleted unless a participation has chosen it.
- **Reads** show the participation's label name, for that participation's category
  only (`labelNameOf` hides a label of another category): the participant list's
  `turnIn.participations[].categoryLabelName` (only the labels people chose are
  read, in one batched read), the same entries in the turn-in live changes, and the
  scoring board's rows and group members (`categoryLabelName`; a group's own row has
  none). The participant list's `admin` group also carries `categoryLabelId` of the
  main participation, for the edit sheet. Results and ranking responses do not
  carry labels. Additional participations have no label (the field is main-only).
  A label rename does not stamp participations, so a desk polling live changes shows
  the new name at its next full load.

**Additional participations** (`app/participation/participationFns.ts`, routes in
`participation-routes.ts`; `scoring:admin`, `scoring:coordinator` or `events:admin`,
and for listing and adding also `accommodation:arrivals` or `accommodation:admin`):

- `GET /events/:eventId/participants/:registrationId/participations` lists them,
  main first, with `categoryName` and `subcategoryName`, and `offeredCategories`:
  the „само допълнителна“ categories the person passes the add rules of below, the
  only ones the add control offers (`POST` itself still takes any category of the
  event that passes those rules).
- `POST …/participations` `{ categoryId }` (serializable unit of work) refuses a
  cancelled registration (409); a category that is not the event's (400); a
  category the person already has, main included, a role not in `allowed_roles`,
  and a category whose `requires_category_id` the person lacks (any participation
  satisfies it) (409, `ParticipationRuleError`). The division is resolved from the
  grade with the same rule as the main one (`bracketsForGrade`): a student in a
  category with grade brackets needs exactly one that fits (else 409); a category
  without brackets, and non-students, get none.
- `DELETE …/participations/:participationId` removes it and the person's scores on
  that category's criteria in the same transaction (scores hang on registration
  and criterion). Refused (409) for the main participation, one with `turnedInAt`,
  one that another of the person's participations requires, or a cancelled
  registration.
- Both writes are in the audit catalog (module `scoring`, object the participant).

**Where additional categories are shown.** Read-only, by name, to everyone who
can open a participant: `basics.additionalCategories` of the participant list
(`[{ participationId, categoryId, name }]`, in the order added) is in the Basics
field group, so no extra permission is needed; the participation list route
feeds only the add/remove controls, which also show divisions and turn-ins. It
is a column („Допълнителни категории“) of the expanded Участници table and a
filter of the simple one. `AdditionalCategories` shows the list in the side
panels of Участници (`ParticipantDetailsSheet`, shared with the expanded table),
in the Registry's participant card and edit sheet, and in the panel of the
Scoring module's „Допълнителни категории“ screen. It adds the add control for
`scoring:admin`, `scoring:coordinator`, `events:admin`, `accommodation:arrivals`
and `accommodation:admin`, and the remove control only for the first three,
because removing deletes scores. The accommodation Участници desk, rooms, hotels
and the coach screens never show it (`useParticipantSheets` option
`additionalCategories`, off by default). A person's own registration (`participantRegistrationResponseSchema`)
carries `additionalCategories: [{ id, name }]` for their detail page. The
participant list carries them too, so the expanded participant table can show
them; they are not in the Registry, accommodation, coaches, badges or printed
lists.

**Changing the main category.** Only `PATCH /registrations/:id` may decide about
additional participations. The body takes an optional `removeParticipationIds`.
When the edit changes the main category (or removes participations), any
remaining additional participation whose category requires a category the person
had and would no longer have (`participationsLeftWithoutRequirement`, chains
included) must be listed for removal; otherwise the response is 409 with
`{ message, issues }`, where `issues` is `{ code:
"main_category_change_affects_participations", affectedParticipationIds,
participations: [{ id, isMain, categoryId, categoryName, subcategoryId,
turnedInAt, affected }] }` (all of the person's participations, main first).
Listed participations are removed (with their scores, refused if turned in) in the
same unit of work. The new main category may not be one the person already holds as
additional (409). The person's own `PATCH /events/:eventId/registrations/me` is
refused (409) whenever a participation would be affected. The admin edit is also refused (409) while the main participation
has a turn-in or scores in its current category; the person's own edit is refused
(409) for the same reason, through the same check
(`assertMainParticipationHasNoWork`), with wording that sends them to the organizers.

**Copying.** Creating an event from an event type copies each template's group
settings (`isGroup`, `maxGroupSize`, `groupFormingDeadline`) and `additionalOnly`,
`hiddenFromPublic`, `allowedRoles`, and remaps `requiresCategoryId` to the event's
own copy (`copyCategorySettings.ts`). `copyScoringConfigFn` does the same onto the
matched target categories; the group settings go through `setCategoryGroupingFn`
(so a category with turned-in work cannot change kind, and a group category may
have no subcategory criteria), and a requirement whose category has no
counterpart is cleared and reported in `skippedRequirements`.

- The `Registration` entity has `participations: Participation[]`, ordered main
  first, then oldest first; use `mainParticipation(registration)`, never
  `participations[0]`. The registration repository loads them with every read
  (one batched query, not one per registration), except reads that name
  `columns`. It refuses constraints on and updates of the moved fields: they go
  through `participationRepository` (`updateMain` bumps `updatedAt`), as do the
  existence guards on categories, subcategories and groups.
- `registrationRepository.create` takes the main participation's data
  (`mainParticipation: { categoryId, subcategoryId, … }`) and writes both rows in
  one transaction (a savepoint inside a unit of work), so no caller can forget it.
- The API stays flat: `categoryId`, `subcategoryId`, `participantGroupId` and
  `turnedInAt` are still on the registration in every response (the certificate
  is not: it is read per participation, see Certificates), put there from the main participation by `toRegistrationResponse` at
  the route boundary. Input bodies are unchanged; use cases split the moved
  fields out (`splitMainParticipationFields`) before updating the registration.
- Migration `0033_participations` creates the tables and copies one main
  participation per registration (cancelled ones included) from the old columns.
  Those columns (`registrations.category_id`, `subcategory_id`,
  `participant_group_id`, `turned_in_at`, `certificate_written`) are kept but
  `@deprecated`: never written, never read, never exposed. A later, separately
  approved migration drops them. `handwritten_certificate` stays on the
  registration too, `@deprecated` the same way: whether a certificate is
  handwritten is now the participation's `certificateStatus`.
- Migration `0034_non_students_main_empty` (data only) makes a non-student's main
  participation empty: for every registration whose role is not `student` and
  whose main participation has a category, it adds an additional participation
  with that category, division, group, label and turn-in and empties those
  fields on the main one. The certificate stays on the main one, which is
  the non-student's certificate for taking part. Scores are untouched.
- Only a student has a main category. One shared rule
  (`assertMainCategoryFitsRole` in `app/category/mainCategoryRule.ts`) refuses
  a main category for any other role with a 400, in the self-registration, the
  staff „Добави участник", the staff edit and the participant's own edit. A
  change of role to a non-student is refused (400) while the main participation
  still has a category, until it is cleared; a person who already holds an old
  value is not refused for an unrelated edit. Registry completion and
  substitution are for students only.

### Certificates

A certificate is marked on a participation: each participation has a
`certificateStatus` — `not_written`, `written`, `handwritten` (written by
hand; „Ръчно написан“) or `not_needed` (none will be made; „Без сертификат“),
one enum column (migration `0039_certificate_status` replaced the boolean
`certificate_written`, true becoming `written`; `0040_certificate_not_needed`
added `not_needed`). A not-needed certificate counts as neither written nor
still to write. It is set
through its own endpoint,
`PATCH /registrations/:id/certificate` with `{ certificateStatus, categoryId? }`
(`scoring:certificates` or `scoring:admin`; `PATCH /registrations/:id` does not
carry it). Without `categoryId` it marks the main participation, a
non-student's certificate for taking part; with one, the person's participation
in that category, and a category they are not in answers 409. The Сертификати
page of the scoring module (`/scoring/:eventSlug/certificates`) reads the
Certificates group of the participant list: besides the main participation's
`certificateStatus`, `rank` and `laureate`, `participations` lists every
participation (`id`, `isMain`, `categoryId`, `categoryName`, `subcategoryId`,
`certificateStatus`, `rank`, `laureate`), the main one first. Rank and laureate
come from that participation's own division's results (its category's when it has
no division or the category is a group category), computed once per scope
for the whole list (a group that awaits a fix has no rank). The group also
derives `attended` from the Registry's arrival and marks `teamOrJury` when the
account is on the event's team or has a jury assignment in it. The page has the
tabs „Всички“ (every certificate of the event: each participation in a
category, so a student in two categories has two rows, followed by the
„Не ученици“ certificates, shown „За участие“ in the category column), one tab per
category (everyone with a participation in it, students and non-students, each
with that participation's own rank, laureate status and mark) and „Не ученици“
(only the certificate for taking part: one row per non-student, their empty
main participation, without the event's team and jury). A teacher in Анекдот
therefore has a row in „Не ученици“ and another in Анекдот's tab, with two
separate marks. Each row sets its certificate with one three-way switch
(„Не“, „Написан“, „На ръка“), on a phone as large buttons on the card; the
quick filters are „Ненаписани“, „Написани“ (by hand included) and
„Ръчно написани“.

### Protocols

Protocols (GLOSSARY.md) are filled into an Excel template chosen on every export
([ADR 0015](../../docs/adr/0015-protocols-from-a-template-chosen-on-every-export.md);
places and two decimals: ADR 0016 and 0017). The code is `app/export/protocols/`
(routes in `http/routes/protocol-routes.ts`, below; the dialog is on „Класиране“):

- `GET /events/:eventId/protocols/warnings` returns `getProtocolWarningsFn`'s
  list as a JSON array; `POST /events/:eventId/protocols` is `multipart/form-data`
  with `template` (the .xlsx, at most 10 MB: 413 over it, 400 when empty or not
  `.xlsx`) and `options` (a JSON string: `{ includeAbsent?, absentText, scopes:
  [{ categoryId, subcategoryId | null, public, internal }] }`; `includeAbsent`
  defaults to true, and false leaves the absent out of „Публичен“ and „Общ“;
  trimmed `absentText` at most 100 characters and not empty while the absent
  are included, at least one scope, each with „Публично“ or „Вътрешно“; else 400
  `{ message, issues }`). It answers with the workbook
  (`Content-Disposition: attachment; filename="<ASCII fallback>";
  filename*=UTF-8''<percent-encoded name>`); 400 for a category or age group not
  of the event, 404 unknown event, 409 an age group of a group category, 422 a
  template that cannot be filled (`issues`). Both: `scoring:admin` or
  `scoring:coordinator`. The audit log keeps the POST without its body.

- `GET /protocols/sample-template` (`scoring:admin` or `scoring:coordinator`)
  returns the sample template of the dialog's „Свали примерен шаблон“, built by
  `sampleTemplate.ts` (the three sheets, every marker each allows, a placeholder
  header and picture; a test keeps it passing the template check, so change it
  together with `markers.ts`).
- `exportProtocolsFn({ eventId, template, absentText, includeAbsent?, scopes }, deps)` returns
  `{ buffer, filename }` (`protocols_<event slug>_YYYY-MM-DD_HH-mm.xlsx`,
  the time in Europe/Sofia; `_public` or `_internal` before `.xlsx` when only
  one kind is selected). A scope is `{ categoryId, subcategoryId | null,
  public, internal }`; „Вътрешно“ is „Общ“ plus a „Жури“ sheet per juror of the scope (the „Жури“ sheet is always required, also for a public-only export).
  A template that cannot be filled (unreadable file, unknown marker, marker on
  the wrong sheet, a juror's name in the „Общ“ page header or footer, a missing sheet the selection needs, a stray row of
  participant markers, ...) throws `ProtocolTemplateError` (422, `message` plus
  `issues`: one Bulgarian sentence per problem, all of them at once).
- `getProtocolWarningsFn({ eventId }, deps)` lists every category + age group the
  dialog offers (a category directly when it is a group category or has no age
  groups) with `participantCount`, `pendingCount`, `unfinishedDraftCount` and
  `noCurrentPhaseWithTopN`.
- Reads: the scope's results from `getCategoryResultsFn` /
  `getSubcategoryResultsFn` (the engine is not repeated), the event's
  registrations, the „Няма да дойде“ marks, profiles (names, juror names: profile
  name, else username) and schools from the directory and repositories, jury
  scores, Participant groups, phases and the scoring config (for the Top-N
  warning). `loadProtocolData.ts` does the I/O; `protocolData.ts` is the pure
  builder (ranked, pending, absent rows; „Публичен“ and „Общ“ list the ranked
  and pending together by total, the absent last; a pending row is light
  yellow with a note on why it has no place yet; per juror their finished participants,
  own places 1, 1, 3; the absent are left out when `includeAbsent` is false). The jurors of a scope are everyone with a jury assignment
  (`juryAssignmentRepository.listByEvent`) for the category whose subcategory is
  null or the scope's, in any phase, plus anyone with jury scores on the scope's
  criteria (a participant's scores in their other categories do not count);
  each gets a „Жури“ sheet and a signature in „Общ“, with no rows if nothing is finished. `markers.ts` holds the marker table (the contract with
  organizers' files: change it together with the sample template and the guide),
  `templateSheet.ts` reads and checks a template sheet, `fillTemplate.ts` copies
  it cell by cell and repeats the sample row, the criterion column and the
  signature block (in „Общ“ side by side, wrapping onto new row pairs, when the
  name cell is narrower than the table, else one below the other; `signatureLayout`
  in `templateSheet.ts`; below the table the criterion column is not repeated
  for values, and a name cell in it takes one column per juror). Absent = active registrations of the scope not turned in, or
  marked „Няма да дойде“ and without a place; those with a place stay ranked.

## Adding a new internal module (e.g. scoring, accommodation)

Mirror the registration module as a vertical slice:

1. `core/entities/<domain>.ts` — Zod entity + input schemas.
2. `core/ports/repositories/<domain>-repository.ts` — the repository interface.
3. `app/<domain>/*Fn.ts` — use-cases; take repositories/directories as injected
   deps; throw domain errors that extend `DomainError` (`core/errors.ts`) with a
   fixed HTTP `status`, so the single `app.onError` handler maps them to
   `{ message }` responses — no per-route try/catch needed.
4. `repositories/<domain>-repository.ts` — Drizzle-backed implementation.
5. `http/routes/<domain>-routes.ts` — HTTP surface; wire deps in
   `bootstrap/create-server-dependencies.ts` and mount in `http/create-app.ts`.
   Validate request bodies with `validateJson(...)` and annotate each route with
   `describeRoute(...)` (both from `http/openapi/`) so it is validated at runtime
   and shows up in the generated OpenAPI document from the same Zod schemas. See
   the "Adding or changing an HTTP route" section in the repo-root `CLAUDE.md`.

### The accommodation & logistics module

Built from migration `0009` onward. It owns hotel/room inventory, the placement
of school groups into hotels, coaches and boarding, day-of presence/badges, and
(pragmatically — see below) payment state. Its tables: `hotels`, `event_hotels`,
`rooms`, `travel_groups`, `travel_group_overrides`, `placement_runs`,
`group_placements`, `room_assignments`, `buses`, `bus_assignments`,
`transport_option_groups`, `participant_logistics`, `participant_payments`.
(`audit_log` is cross-cutting, not part of this module — see "Audit trail".)
Entities live in `core/entities/accommodation/`.

Three shape decisions worth knowing before touching it — the full reasoning and
the still-open questions are in
[accommodation-phase0.md](./accommodation-phase0.md):

- **A `travel_group` is a school's whole travelling party** (students, teachers,
  parents, drivers) and is the **unit of placement** — never split across hotels.
  Its _membership is derived_ from `registrations.school_id` at read time rather
  than stored, so it cannot go stale; `travel_group_overrides` is the single
  documented exception. A group that divides at the last minute is split by
  hand into a **subgroup** — a `travel_group` with neither a school nor an owner,
  whose members are exactly the registrations overridden into it; it is deleted
  once empty. A group carries its own staff-only **note** (`travel_groups.note`,
  migration `0029`, `PATCH …/travel-groups/:travelGroupId/note`), shown on the
  group at the Registry. Do not confuse it with `participant_groups`, which is a
  **scoring** team scoped to one category.
- **Placement is a dry run first.** A `placement_run` stores its params and the
  resulting diff with status `proposed` and writes nothing; committing applies it.
  Manual/pinned placements are fixed input to an `incremental` re-run and still
  consume capacity. This is what makes re-running safe.
- **Presence is orthogonal facts, not a status enum** (`will_attend`,
  `boarded_at`, `arrived_at`), projected onto the UI's single status by
  `deriveArrivalStatus`. `will_attend = false` is a staff-set logistics flag and
  is deliberately **not** either registration cancellation status.
  The same `participant_logistics` row also carries the pre-event **call status**
  (`call_status`: `not_called` / `call_again` / `called`, legacy `is_called`)
  and the staff-only **note** (`note`, e.g. rooming requests) — migration
  `0012`. Clients always send the target call status; the server never cycles
  it, so concurrent clicks converge. That call status is Accommodation's (the
  desks', `…/call-status`); Logistics keeps its own beside it
  (`logistics_call_status`, migration `0031`, `…/logistics-call-status`, the
  escorts' „Обаждане“ on `Качване в автобус`), and neither says anything to the
  other. `will_attend = false` („Няма да дойде“) is one fact for every module:
  the desks set it (`…/attendance-intent`), the Registry (`…/arrival`
  `not_coming`) and the coach (`POST …/not-coming`, only for someone not
  aboard, recording Logistics' call as `called`; undone either alone or with
  boarding at once). While it is set the coach's own writes are refused with
  409 — boarding, Logistics' call status and the transport payment — so
  only a substitution can be recorded for them there; the desks' fields stay
  free. Scoring is locked too: turn-in (`setRegistrationTurnedInFn`) and every score write (`submitScoresFn`,
  `finishScoresFn`, `correctMyScoresFn`, `correctJurorScoresFn`) throw
  `NotComingLockedError` (409); scores already recorded stay and can still be
  read. The board's rows and the Turn-in group carry `willAttend`, and both
  screens show such a participant grey at the bottom with „Няма да дойде“.

`participation_role` includes `driver` ("Шофьор на групата", migration `0012`).
A driver is a member of the school's travel group but is **not** an
accompanying adult for the placement engine's student-only-group warning —
driving the coach is not supervising the students.

**Transport options are per-event configuration, not code** (migration `0010`).
A `transport_option_group` is one admin-defined question for one organised
route (`organized_sofia` / `organized_plovdiv`) — "Кога пристигаш в Пловдив?",
a stop, a direction — with an ordered list of `choices`. The register flow
reads them (public `GET /events/:eventId/transport-options`) and renders one
field per group; the participant's answers are stored on the registration as
`transportation_options` (`{ groupId: choice }`) and validated on every
registration write by `checkTransportOptions` (missing required answer, choice
not offered, answer for another route → 400 with per-group `issues`). Admins
manage the groups under `events:admin` (`POST/PATCH/DELETE
/events/:eventId/transport-options[/:groupId]`). Deleting a group leaves
existing answers in place as orphans — staff still want to see what people
said. Coaches (`buses`) remain the vehicles the ops team assigns people to; the
option groups describe the _route_, which is why they hang off the
`transportation_type` rather than off a bus.

**Legacy features deliberately not carried over** (legacy Laravel logistics app,
reviewed for SELIA#88): staff hard-deleting a participant or mass-deleting a
whole group (cancel the registration instead — `status = "cancelled"` removes
them from every operational view and keeps the record); a server-side
"advance to next state" toggle; the separate three-value
Банка/Брой/Проформа payment vocabulary alongside the seven-value payment status
(one vocabulary here, used by both payment fields: accommodation and
transport — one status, written by the desks for a payment in advance and by
logistics for one on the bus); an all-participants data API that checked no role; free
text hotel/bus names; user administration inside the app (Logto owns users and
roles); and live geocoding of participant cities through a third-party service.

`participant_payments` is finance state, not accommodation state. It lives here
only because the bus and hotel views cannot function without it, and it is
isolated in its own table so it can be extracted wholesale if a finance domain
appears.

Its HTTP surface is three route files, split by the role that uses them rather
than by aggregate — `accommodation-routes.ts` (admin: inventory, travel groups,
the run lifecycle), `accommodation-hotel-routes.ts` (rooms and occupancy), and
`accommodation-ops-routes.ts` (the day-of writes). Permissions separate
**capability, not rows**, with one exception: an escort (`logistics:boarding`
without `logistics:admin`) works only on the coach they escort. A coach's
escorts are Logto subjects stored on the coach (`buses.escort_subjects`, at most
one coach per escort per event, `escortFns.ts`); the coach list, the participant
list, boarding and the transport payment all check it. New escorts come
from the event's team (see "The Event team" below); `PUT …/buses/:busId/escorts`
refuses one who is not on it (400) and, with `grantRole: true`, first gives the
role whose only permission is `logistics:boarding` („Придружител автобус“) to
escorts who lack it (without it, 409 naming them). The coach list
(`GET /events/:eventId/buses`) names each coach's `escorts`.

**Live changes on the desks.** The turn-in, boarding, certificates,
additional categories and Registry desks (and the scoring board, whose endpoint is described with the
scoring module above) run mostly on phones over a poor connection, so after loading the participant list once they
poll, every 10 s while the page is visible (`useLiveChanges`), a small endpoint
for only the rows changed since their last poll
(`app/shared/liveChangesFns.ts`, `core/entities/live-changes.ts`):
`GET /events/:eventId/turn-ins/changes` (`active`, `turnedInAt`, `attended`, `willAttend`;
the turn-in permissions) and `GET /events/:eventId/boarding/changes` (`active`, `busId`,
`boardedAt`, `willAttend`, `logisticsCallStatus`, `transportStatus`, `payment`, `incomplete`; `logistics:boarding|admin`, an escort only
for their coach) and `GET /events/:eventId/certificates/changes`
(`active`, `attended` and `participations`: `id`, `isMain`, `categoryId`,
`subcategoryId`, `certificateStatus` of each, so a mark on one participation
never moves another; `scoring:certificates|admin`; rank and laureate come only
with the list) and
`GET /events/:eventId/registry/changes` (`active`, `busId`, `willAttend`,
`boardedAt`, `arrivedAt`, the staff `note`, `payment`, `incomplete`,
`additionalCategories`; `accommodation:arrivals|admin`) and
`GET /events/:eventId/additional-categories/changes` (`active`, the main
`categoryId`, `additionalCategories`; `scoring:admin|coordinator`, `events:admin`,
for the Scoring module's „Допълнителни категории“ screen). `since` is the previous answer's `cursor` (the server's time);
a registration comes back when any of its sources was stamped after `since`
less a 10 s overlap (every one without `since`): the registration, any of its
participations (turn-in, group, certificate), its logistics (coming, boarded,
arrived, note), its payment state or its coach assignment. Removing an additional
participation stamps the registration, because the deleted row can no longer say
it changed. One shared function
(`changedRegistrations`) answers that for all five endpoints, and each only
picks its fields, so a desk may receive a row that changed for a reason it does
not show; a client applies rows idempotently, so that is harmless. The scoring
board keeps its own logic (it also stamps scores and collapses groups) but
counts participation stamps too. A row the list does not have, one cancelled since or
one on another coach makes the client reload the list instead. `payment` is the
answers given at registration (`registration.payment`), so a change made on
another desk shows without a reload. The boarding and Registry polls also carry
`travelGroupsVersion`, a fingerprint of who is in which travel group and of each
group's name and note: membership is derived and returning someone to their own
group deletes the override, so no row's stamp can say it changed. When it differs
from the previous poll's the client reloads the list. It is computed without
`syncTravelGroupsFn`, so a poll never writes. `incomplete` is the
list's `travel.incomplete`, so a registration completed on another desk loses its
„Недовършена регистрация“ there too. A row another
desk changed is highlighted for half the poll, 5 s (`useLiveHighlight`); one
that was on screen stays there while highlighted even if it no longer matches
the page's filters, with a ring beside its name counting down to its going
(`LeavingRing`), then the filters apply; one that newly matches shows at once. Beside
the page title, `LiveRefreshIndicator` shows the polling without numbers: a
ring emptying until the next poll, chasing dots during one, red after a failed
one; hovering or tapping it gives the data's time and the next poll's. A coach
assignment that is deleted leaves no stamp, so that shows only on reload. See
`docs/logto-setup.md` for the permission table.

Accommodation has no separate template tables. `hotels` is the reusable global
catalog, while `event_hotels` (capacity/order) and `rooms` (label/capacity) are
per-event configuration. Nothing is copied implicitly: a new event starts with
no event hotels unless the creator names a source event
(`POST /events` `copyHotelsFromEventId`, which additionally needs
`accommodation:admin`), or an accommodation admin later runs
`POST /events/:eventId/hotels/copy-from/:sourceEventId` (`copyEventHotelsFn`).
Either path clones the source's hotels (capacity, position) and their rooms,
remapping the new event-hotel ids — and only onto an event with no hotels yet
(otherwise 409), so a copy never merges into an existing setup. It
copies configuration only: group placements, room occupants, payments and other
operational state start empty. The scoring setup can likewise be cloned at
creation (`copyScoringFromEventId`) — from a different event than the hotels —
or later by a scoring admin with
`POST /events/:eventId/scoring/copy-from/:sourceEventId` (`copyScoringConfigFn`).
Each event owns its categories and grade groups, so the copy matches them by
slug (then name) and grade groups by name; phases are matched by slug and
updated, the matched categories' criteria are replaced and their settings
upserted. The matched categories' own settings are copied too: group kind,
largest group, „само допълнителна“, hidden from public, the
allowed roles and the required category (remapped). Source categories with no match are reported back as skipped. The
copy is refused with 409 once the target event has any score, since replacing
criteria would drop them.

An event category's criteria are edited only from the scoring setup
(`PUT /events/:eventId/categories/:categoryId/criteria`, `scoring:admin`); the
events module's `PATCH /categories/:id` leaves them unchanged unless `criteria`
is sent (the event-type templates still send them). A criterion is identified
by its label + phase, so the same label can appear once in each phase (e.g.
„Граматика“ in both the essay and the test phase); template criteria have no
phase.

The placement engine itself (`app/accommodation/computePlacement.ts`) and the
group-membership rule (`resolveGroupMembership.ts`) are **pure functions with no
I/O**, mirroring `computeCategoryResults` in the scoring module — snapshot in,
proposal out, no clock and no randomness, so the same input always yields the
same diff. That is what makes a dry run trustworthy.

Reference another domain **by id** and read it **through its repository port** —
never by joining across domain tables in `app/` code. Keep foreign keys within a
domain. Later extraction then means swapping the in-process repository for an M2M
REST client behind the same port, with no change to the use-cases.

**Writing several rows atomically.** When a use-case makes more than one write
(or a read-then-write invariant), run it inside the transaction port rather than
issuing autocommitted statements. The route wraps the call in
`dependencies.unitOfWork.run((scope) => useCaseFn(payload, scope))`: `scope` is a
`TransactionScope` — every repository bound to one transaction — and because it
is a structural superset of each use-case's own `Dependencies`, the use-case
stays transaction-agnostic. Everything commits or rolls back together (including
on a thrown domain error). Pass `{ isolationLevel: "serializable" }` for
read-then-write invariants (e.g. an examiner cap); it is retried on serialization
failures. The port lives at `core/ports/services/{database-service,unit-of-work}.ts`
and is implemented in `bootstrap/create-unit-of-work.ts` +
`infrastructure/db/database-service.ts`. For a single insert-or-update on a
unique key, use the repository's atomic `upsertMerge`-backed method instead of a
find-then-write.

### The Schedule module

The event programme, built as a core module rather than a satellite and edited
live, with no versions or publishing ([ADR 0004](../../docs/adr/0004-schedule-is-a-core-module-without-versions.md);
terms in [GLOSSARY.md](../../GLOSSARY.md)). Code: `core/entities/schedule.ts`,
`app/schedule/*`, `repositories/schedule-repository.ts`,
`http/routes/schedule-routes.ts`, migrations `0027_schedule` and
`0028_schedule_entry_changes` (the entry history and `updated_by`).

**Entities.** `schedules` (one per event, `event_id` unique, cascades with the
event; created lazily the first time Staff open it; flags `visible` and
`timeline_locked`), `schedule_locations` (name unique per Schedule),
`schedule_entries` (date, optional `start_time`/`end_time`, title, optional
Location, `audiences` as a `schedule_audience[]` where empty means everyone,
description, notes (for the event's team and `schedule:admin` only), ≤ 20 `http(s)` links, `hidden`, `shown_at`,
`changed_at`, `withdrawn_at`, `updated_by`: the Logto subject of the last
writer), `schedule_entry_owners` (entry, Logto subject, Task) and
`schedule_entry_changes` (the entry's history: one row per write with the actor,
the action `created`/`copied`/`updated`/`moved`/`hidden`/`shown`/`withdrawn`/
`restored`/`owners` and `[{ field, from, to }]` for the fields that changed; the
Location is stored by name and Owners as subjects with Tasks; it goes with the
entry on purge). A write that changes no field adds no row. The Zod limits are mirrored by CHECK constraints, and
`location_id … ON DELETE RESTRICT` backs the blocked Location delete
(`ScheduleLocationInUseError`, 409, reports the usage count).

**Who reads what.** `isStaff(principal)` (`core/permissions.ts`) is any
backoffice permission other than only `scoring:jury`. `getScheduleFn` projects
the Schedule per reader (`app/schedule/projection.ts`): Staff see everything
(hidden, withdrawn, Owners and Tasks) even while the Schedule is not visible.
The notes go only to Staff on the event's team or with `schedule:admin`
(`seesScheduleNotes` in `app/schedule/scheduleFns.ts`); the same rule drops
notes changes from an entry's history and the Бележки column from the Excel
export. `overlapsWith` is filled only for `schedule:admin` (empty for other
Staff); „Моите задачи“ still shows each caller their own. A juror gets, whether or not the Schedule is visible, the entries
of the event's period for the `jury` Audience or for everyone, hidden ones too
(the only non-Staff reader who gets `hidden`, and only as `true`), without the
Staff-only fields (notes, Owners and Tasks, who changed it last); anyone else gets
403. A withdrawn entry stays (struck through) for non-Staff until its date has
passed in Europe/Sofia; Staff always see it so it can be restored or purged. The
response groups entries by date, with "Ден 0…N" labels from the event's
dates and an `outOfPeriod` flag for a date outside the Schedule's period
(`registrationOpensAt`, or `startsAt`, to `endsAt` + 7 days). Entries whose
date is outside the period are **Staff-only**: Staff see them, flagged; jurors
and the Portal never do. Dates with no entries the reader can see
are omitted.

**Owners and overlaps** (`app/schedule/intervals.ts`, used by the projection and
by `app/schedule/taskFns.ts`). For Staff each Owner carries a `name` from the
Staff list (the Logto directory, through its cache; `null` when the subject is
no longer in it) and `overlapsWith`: the ids of the other entries on the same
date where the same Owner is also an Owner, both are timed, and
`a.start < b.end && b.start < a.end`. Back to back is not an overlap. An entry
with a start but no end is a point at its start, so it overlaps only entries
that strictly contain it. Withdrawn entries are left out on both sides; hidden
ones are included. Entry writes return the same Owner view, which reads the
Schedule to compute the overlaps, so a write that touches one entry can change
another entry's `overlapsWith` until the next read.

**Owners are saved with the entry.** `POST …/entries` and `PATCH …/entries/:entryId`
take `owners: [{ subject, task }]` (on a PATCH, left out means unchanged) and
write the entry and its Owners in one transaction. Someone newly made an Owner
must be on the event's team (`ScheduleOwnerNotInTeamError`, 400, and nothing is
saved); an Owner who has since left the team may stay. Saving the same Owners
again writes nothing; otherwise the change is an `owners` row in the history
and moves `updatedAt`, but not the marks.

**Marks** (`app/schedule/marks.ts`, time from the injectable `Clock`). `shownAt`
is set when an entry is created visible or shown; `changedAt` moves only when a
visible field (date, times, title, Location, Audiences, description, links)
changes while the entry is visible. Notes, Owners, Tasks and edits made while
hidden never move it. "ново" is `changedAt = shownAt`, "променено" otherwise,
for 2 hours after `changedAt`; a change within 10 minutes of `shownAt` resets
both stamps (so it stays "ново"). Restoring a withdrawn visible entry counts as
a change.

**Optimistic locking.** Every write to one entry carries the `updatedAt` the
client last saw (`expectedUpdatedAt`; a query parameter on the two `DELETE`s); a
stale one is refused with `ScheduleEntryConflictError` (409). Entry writes run
in `unitOfWork.run(…, { isolationLevel: "serializable" })`. A withdrawn entry is
read-only until restored (409). The two `DELETE`s also carry the entry's
`date`, `startTime`, `endTime` and `title` as their body, unused by the write:
it is there only so the audit trail keeps what was withdrawn or purged, since a
purged entry can no longer be looked up.

**Cache and ETag.** The stored Schedule (schedule row, Locations, entries,
Owners) is cached per event in memory: `ScheduleCache` (port in
`core/ports/services/schedule-cache.ts`, implementation in
`infrastructure/cache/in-memory-schedule-cache.ts`, injected as
`scheduleCache`), read through `loadScheduleSnapshot` (`app/schedule/snapshot.ts`)
by the projection, my tasks, export and the Portal reader. Event
data (dates, name) is read fresh each time, so only Schedule rows are cached.
Every write under `/events/:eventId/schedule*` clears the event's snapshot in
the route layer, after the handler has committed (so a read cannot cache a
pre-commit state: `invalidate` bumps a generation and `store` drops a snapshot
read before it). A Staff read that has to create the Schedule clears it too.
The cache lives in one process, so a second server instance would need a shared
cache. `GET …/schedule` and the Portal's `GET /me/events/:eventId/schedule`
send a strong `ETag` (the SHA-256 of the body the reader gets, so it moves with
the marks and the reader's view) with `Cache-Control: private, no-cache`, and
answer `304` with no body to a matching `If-None-Match` (`http/etag.ts`).

**Endpoints** (all under `/api`; the Tag is "Schedule"):

| Route | Who |
|---|---|
| `GET /events/:eventId/schedule` | Staff or juror (`requireUser` + use-case check) |
| `PATCH /events/:eventId/schedule` (`visible`, `timelineLocked`) | `schedule:admin` |
| `POST /events/:eventId/schedule/entries` (with its `owners`) | `schedule:admin` |
| `PATCH …/entries/:entryId` (optionally `owners`, replacing them) | `schedule:admin` |
| `POST …/entries/:entryId/move` (409 while the timeline is locked) | `schedule:admin` |
| `POST …/entries/:entryId/hidden`, `POST …/days/:date/hidden` | `schedule:admin` |
| `DELETE …/entries/:entryId` (withdraw), `POST …/entries/:entryId/restore`, `DELETE …/entries/:entryId/purge` (withdrawn only) | `schedule:admin` |
| `GET …/schedule/entries/:entryId/history`: the entry's writes, newest first, with the actor's name and the changed fields (Owners as „Име — задача“; notes changes only for those who see the notes); body `{ history }`. Staff also get `updatedBy { subject, name }` on every entry of the Schedule | Staff (`requireUser` + use-case check; anyone else gets 403) |
| `GET …/schedule/my-tasks`: the caller's own entries with their Task and `overlapsWith`, by date and time; withdrawn ones until their date passes; body `{ days }`, no envelope | Staff (`requireUser` + use-case check; anyone else, a juror included, gets 403) |
| `GET /me/events/:eventId/schedule`: the Portal's Schedule, body `{ schedule: { tabs } }`; tab `mine` („Моята програма“, the caller's Audiences) and, unless the caller is a student, `students` („Програма на учениците“) | `requireUser` (own registration checked in the use-case: 404 `ScheduleNotAvailableError` without a non-cancelled registration for the event — unless the caller holds `events:admin` — or while the Schedule is not visible) |
| `GET …/schedule/locations` (with usage) | `schedule:admin` |
| `POST …/schedule/locations`, `PATCH`/`DELETE …/schedule/locations/:locationId` | `schedule:admin` |
| `GET …/schedule/copy-source?sourceEventId=`: the source event's live entries (withdrawn left out) with their Day labels, and its Locations | `schedule:admin` |
| `GET …/schedule/export.xlsx`: one sheet, one row per entry by date and time (Дата, Ден, Начало, Край, Събитие, Място, Групи, Описание, Линкове, Бележки, Отговорници, Скрит, Отпада; Бележки only for those who see the notes), hidden and withdrawn entries included, every cell a string; file `programa-<event-slug>.xlsx`; built with the shared `generateExcelWorkbook` (`app/schedule/exportFns.ts`) | Staff (`requireUser` + use-case check; a juror gets 403) |
| `POST …/schedule/copy` `{ sourceEventId, entryIds, locationIds }`: adds only. Entries arrive hidden, with no Owners; dates move by the difference of the events' start dates (Day 2 stays Day 2); Locations are matched by name and added when missing; one `unitOfWork.run` (serializable). Copying into the same event, a missing start date, or an id not in the source is a 400. Returns `{ entries, locations }`, the counts added (`locations` is the Locations newly created in the target) | `schedule:admin` |

**Portal reader** (`app/schedule/portalFns.ts`). A participant's Audiences come
from the `participationRole` of their non-cancelled registrations for the event
(`cancelled_by_*` do not count, `waitlisted` does): student -> `students`,
teacher and director -> `teachers`, parent -> `parents`, chaperone and driver ->
`chaperones`; several registrations give the union. A caller with
`events:admin` also gets `teachers` and `chaperones`, registered for the event
or not, so an admin sees the adults' Portal (with „Програма на учениците“);
still only while the Schedule is visible. The projection takes
`{ kind: "audience", audiences }` (a juror is `["jury"]`), so the Portal gets
only visible, non-hidden, in-period entries for those Audiences or for everyone,
withdrawn ones struck through until their date passes, marks, and just
`locationName` (never notes, Owners, Tasks or the Locations list).

**Portal SPA** (`/me/$eventSlug/schedule`, `pages/PortalSchedulePage.tsx` +
`pages/participant/PortalScheduleView.tsx`, data hook `usePortalSchedule` in
`application/me.ts`): built in the registration page's own frame (heading,
bordered card panel, Portal buttons), not with backoffice components. Tabs
„Моята програма“ / „Програма на учениците“ show only when the API returns both.
Below them one tab per day (Portal-style buttons): the weekday and date
(„пт 23.10“) with „Ден N“ on a second line when the date has a Day label.
`?day=YYYY-MM-DD` selects the day, and pressing a day writes it there; without
it (or for a date with no programme) the day nearest today is selected
(`nearestDayOf`): today when it is one of the days, the first before they start,
the last after they end, the next one on a day in between.
Entries show time or „Без час“, title, location, description, links, „ново“ /
„променено“ marks and „отпада“ struck through. It refetches every 30 s. While
the endpoint answers 404 (the Schedule is not visible) the page says
„Програмата предстои“. A „Програма“ button leads there from every
non-cancelled registration: on the registration page (`/me/$eventSlug`) and on
the current registrations in `/me`. The Portal never redirects to the Schedule
on its own.

**SPA** (`/schedule/:eventSlug/…`, accent `rose`, `canAccess` = Staff or
juror; `ScheduleLayout` + `pages/schedule/*`, data hooks in
`application/schedule.ts`). `/schedule` is the shared event picker. The menu
shows Програма and Моите задачи to Staff, and Места and Настройки only with
`schedule:admin` (the routes behind them require it too).

- **Day tabs everywhere** (`DayTabs` + `useDayTabs`, labels from
  `dayTabLabelOf` in `lib/scheduleFormat.ts`): Програма and Моите задачи
  show one day at a time, even when there is only one. A tab reads
  „пт 23.10“ with „Ден N“ under it (dates outside the event's days have no
  second line); today (Europe/Sofia, `todayInSofia`) is the default when it is
  one of the days. There are no day headings. Saving an entry on another date
  switches to that date's tab.
- **Програма** (`/`, `SchedulePage`): the title carries a „Видима“ / „Скрита“
  badge (Staff only) for the Schedule's `visible` flag. From `lg` up a „График / Списък“
  toggle (`ViewModeToggle`, state in `useScheduleViewMode`, not remembered) shows the
  day as `DayTimeline` (the default) or as cards; phones always get the cards.
  - Filters (Staff; never a juror), kept in the address (`?audience=&owner=`,
    `validateScheduleSearch` in `lib/scheduleTeam.ts`): a group select
    („Всички групи“ or one Audience; entries for everyone always stay) and, for
    `schedule:admin`, one Team member („Задачите на <име> ✕“). Both filter the
    list and the timeline; a day with nothing left says so.
  - For `schedule:admin` the Програма page takes the full width (no
    `max-w-4xl` like the other pages), to fit the team panel.
  - Team panel (`TeamPanel`, `schedule:admin` only): a column on the right from
    `lg` up (sticky below the header, scrolling on its own when taller than
    the screen), a closed „Екип (N)“ block above the day on smaller screens. One
    card per member of `GET /events/:eventId/team` with the day's Tasks (live
    entries they own, hidden and untimed ones included), busy time (shared time
    once) and a bar of it on a shared hour range (08–20 at least), with
    overlapping runs in bright yellow and each run's time and entries on hover
    (`memberLoad` / `barRange` in `lib/scheduleTeam.ts`). Members with an
    Overlap that day are on top and painted yellow; then the chosen order
    („Брой задачи“ by default, „Заето време“, „Име“; remembered in
    `localStorage`), picked in a dropdown beside the „Екип (N)“ heading on
    desktop and at the top of the opened block below `lg`. Clicking a card sets the Team member filter; clicking it
    again clears it.
  - Overlaps (`schedule:admin` only, since only they get `overlapsWith`): an
    entry with one is painted yellow, in the cards and on the timeline (with
    a Team member chosen, only that member's Overlaps count), and each such
    Owner gets a yellow triangle whose tooltip names the other entries
    (`OverlapMark`).
  - `DayTimeline`: a vertical time axis (2 px per minute), overlapping entries
    in columns (`lib/scheduleTimeline.ts`, the same layout as the old app's
    `lanes.go`), untimed entries in a strip on top. A block is opaque in the
    module colour and shows, in compact type, the time, title and mark on one
    line, then the Location, then the Audiences as coloured chips and the
    Owners as „Отговорник: <име>“ chips (blocks under 50 minutes show only the
    first two lines). Hovering a block shows the whole entry in a tooltip
    (time, title, marks, „скрит“, Location, Audiences, Owners with their Task,
    description, notes, links). Drag to move and drag the bottom edge to resize in 5
    minute steps through `POST …/move`; the drag is off, with a lock indicator,
    while `timelineLocked`, and for readers without `schedule:admin`. Clicking a
    block opens the edit form.
  - The cards show time, title, marks, „скрит“, Location, Audience chips,
    description, links, Owners (chip + Overlap triangle + Task), for Staff
    „Последна промяна: <име> · <час>“, and last the notes (only for those who
    get them). Actions for
    `schedule:admin`: Редакция, Скрий/Покажи, Отмени (withdraw,
    confirmed in a dialog), and on a withdrawn entry Върни and Махни
    окончателно; every Staff member gets История. A day can be hidden whole.
  - The entry form sheet (`EntryFormSheet`, new and edit alike): Location from
    the list, Audiences as checkboxes, and „Отговорници“ (`OwnerPicker`): the
    members of `GET /events/:eventId/team` as a list (a search field above
    10); clicking one picks them and opens their Task field, clicking again
    takes them off. A member who is not Staff is marked „няма достъп до
    Програмата“; a current Owner off the team sits on top marked „не е в
    екипа“ and can only be taken off. A yellow triangle marks whoever already
    owns another live entry at the form's date and time (`bookedAt`), with the
    entries in its tooltip. The Owners are sent with the entry, so one
    „Добави“ / „Запази“ saves both. When editing, „Последна промяна: <име> · преди 5 мин“
    (relative, the exact time on hover; `RelativeTime`) sits right above the
    footer, and the footer holds История (an icon button, its label on hover), „Отмени записа“ (or Върни), Скрий/Покажи
    (confirmed in a dialog; it saves only the hidden flag and closes the
    form), Отказ and Запази.
  - `EntryHistorySheet`: the entry's writes newest first, each with the action,
    who and when, and the fields it changed (before → after).
- **Моите задачи** (`my-tasks`, `MyTasksPage`, every Staff member): the
  caller's entries with their Task, hidden/withdrawn flags and Overlap
  warnings, refetched every minute; phone-first cards, and from `lg` up the
  same „График / Списък“ toggle with a read-only `DayTimeline` whose blocks
  show the Task.
- **Места** (`locations`, `schedule:admin`): add, rename, delete (blocked while
  in use, with the count).
- **Настройки** (`settings`, `schedule:admin`): two cards, „Програмата е
  видима“ and „Заключена времева линия“, each with a state badge and a button
  coloured by the action it does („Покажи програмата“ green, „Скрий
  програмата“ red text, „Заключи“ filled, „Отключи“ outline); the copy from
  another event (pick the source event, then checkboxes for its entries
  grouped by day with „Избери всички“ per day and for its Locations,
  confirmed in a dialog); the Excel download.

A 409 on an entry shows „Записът е променен от друг, отвори го наново“ and
refetches. Owners show by name (fallback „Непознат потребител“).

**Chips** (`ui/components/AudienceBadge.tsx`, shared, not Schedule-only):
`AudienceBadge` gives each Audience its own colour (Ученици sky, Учители
violet, Родители emerald, Придружители amber, Жури fuchsia, Екип slate, light
and dark), `AudienceBadges` renders an entry's list or „Всички“ when it is
empty, and `OwnerBadge` is „Отговорник: <име>“.


### The Event team

The people who work on one event, added by hand by the Organizer
([ADR 0009](../../docs/adr/0009-event-team-is-a-list-not-access.md); terms in
[GLOSSARY.md](../../GLOSSARY.md)). Being on the team grants nothing: access
stays with the Logto roles. Schedule Owners and new bus escorts must be Team
members; jurors are assigned per category as before. Code:
`core/entities/event-team.ts`, `app/team/teamFns.ts`,
`repositories/event-team-repository.ts`, `http/routes/team-routes.ts`,
migration `0030_event_team`.

**Entity.** `event_team_members` (`event_id`, `member_subject`, `added_by`,
`created_at`; primary key on the event and subject; cascades with the event).

**Roles.** `ParticipantDirectory.listRoles()` reads our roles from Logto: User
roles that carry at least one permission of `LOGTO_API_RESOURCE` (only those
permissions are kept), each with its holders, cached for a minute.
`assignRole` gives one more role (`POST /api/users/:id/roles`), `removeRole`
takes one (`DELETE /api/users/:id/roles/:roleId`). The bus escort's role is
found by its permissions, not its name (`findEscortRole`). On the team page the
Organizer edits a member's roles: a role is `grantable` for the caller when
each of its permissions is one they hold or a function of a module they
administer (`<module>:admin`); `events:delete` and `service:*` only their
holders pass on (`canGrantPermission` in `core/permissions.ts`). Roles are the
account's, so a change applies in every event. The change itself is
`changeRolesFn` (`app/shared/roleFns.ts`, shared with „Потребители с роли“
below; [ADR 0010](../../docs/adr/0010-roles-are-given-from-the-backoffice.md)):
the body `{ add, remove }` names each role by `id` and `name`
(`roleChangeBodySchema`; a role in both is a 400), so the request kept in the
audit trail says what changed. Every role is checked before anything is
written: 400 `RoleNotFoundError` for an id that is not ours or a name that is
not that role's, 403 `RoleNotGrantableError` for a role the caller may not
change, 403 `OwnRolesError` for one's own account. Roles already given or not
held are skipped.

| Route | Who |
|---|---|
| `GET /events/:eventId/team`: each member with name, contacts, our `roles` (id, name and permissions), `staff` (holds a permission that makes them Staff), `escortRole`, `registered` (a non-cancelled registration for the event), `ownerOf` (live entries), `escortOf` (coach name) and `workDeclarations` (their active Work declarations by name, each with `validUntil` and `expiringSoon`; see „Служебни декларации“ above); sorted by name; body `{ members }` | `events:admin`, `schedule:admin` or `logistics:admin` |
| `GET …/team/candidates?q=` (≥ 3 characters): up to 20 accounts whose name, username, e-mail or phone contains `q`, without those registered for the event (non-cancelled), each with `inTeam` | `events:admin` |
| `POST …/team` `{ subjects }`: adds; members already on the team stay; an unknown account is a 400. Also how a team is copied from another event. Returns the whole team | `events:admin` |
| `POST …/team/accounts` `{ givenName, familyName, email, phone }`: for someone with no account, makes one in Logto with a generated password and puts it on the team (no role); returns `{ credentials: { subject, name, email, phone, password } }` once, 201. Only the names of the body are kept in the audit trail | `events:admin` |
| `GET …/team/roles`: our roles (`id`, name, permissions), each with `grantable` for the caller; by name; body `{ roles }` | `events:admin` |
| `PATCH …/team/:subject/roles` `{ add, remove }`: `changeRolesFn` with the team page's rule; 404 `TeamMemberNotFoundError` when the account is not on the team. Returns the whole team | `events:admin` |
| `DELETE …/team/:subject`: 409 `TeamMemberInUseError` while they are an Owner of a live entry or escort a coach, naming both; serializable | `events:admin` |

**SPA.** „Събития“ → „Екип“ (`EventTeamPage`): the table (roles as chips with
their permissions on hover, „Без роля“, „има регистрация за събитието“, the
member's assignments), „Добави“ (search) and „Копирай от друго събитие“
(another event's team with checkboxes; copying only adds). Under the search,
„Няма го? Създай профил“ opens `NewAccountDialog` (see below), started from
the search text. The pencil by a member opens `RolesSheet` (shared with
„Потребители с роли“): our roles as checkboxes with their module's colour,
those the caller may not give or take disabled (shown only when the member
holds them), read-only for one's own account, a confirmation before taking
every role; saving calls `PATCH …/team/:subject/roles`. Role chips
(`RoleBadge`, `ui/lib/roleAccent.ts`) take the colour of the module of their
permissions, solid graphite when they span several modules.

**New sign-in accounts** (`app/shared/signInAccountFns.ts`). For a Team member
or a juror who has no account: `createSignInAccountFn` first looks up every
account holding the e-mail or the phone (`findByIdentifiers`); any match is a
409 `AccountExistsError` with them in `issues.accounts` (two when the e-mail
and the phone are different people's), and an existing account's password is
never changed. Otherwise it creates the account (`createSignInAccount`:
`POST /api/users` with `primaryEmail`, `primaryPhone` normalised to digits
with the country code, `name` „Име Фамилия“, `profile` and `password`). The
password is 12 characters from capitals, small letters, digits and `_`, with
at least one of each and no look-alikes (0/O/o, 1/l/I/i, 2/Z/z, 5/S/s, 8/B,
j), from `node:crypto`'s `randomInt`. It is returned once and kept nowhere.
`POST /judges` (`scoring:admin`, `createJurorAccountFn` in
`app/scoring/listJudgesFn.ts`) does the same and gives the role whose only
permission is `scoring:jury` (409 `JurorRoleNotFoundError`, checked before
anything is created, when there is none); if giving the role fails, the
account stays without it. In the SPA, `NewAccountDialog` (given name, family
name, e-mail, phone, all required) shows the result once: the address to sign
in at (the SPA's origin), e-mail, phone and password, with „Копирай“; while it
is shown, only „Готово“ or ✕ closes it. A taken e-mail or phone lists the
accounts with „Добави него“ (team) or „Избери него“ (jury, only for accounts
that already have the juror's role). On „Оценяване“ → „Жури“ the action sits at
the foot of the „Член на журито“ dropdown („Няма го? Създай профил“), and the
new juror is then selected in it.

**Many jurors at once** (`app/scoring/jurorImportFns.ts`, `scoring:admin`). The
SPA reads a CSV (`Име, Фамилия, Имейл, Телефон`; `,` or `;`; at most 200 rows)
and sends the rows as typed to `POST /judges/import/preview`, which changes
nothing and is not recorded. For each row it answers `new` (no account has
the e-mail or the phone, and all four fields are there), `existing` (the one
account holding the e-mail or the phone, with `isJuror`) or `error` with a
message: an invalid e-mail or phone, neither of them, the two belonging to
different accounts, missing fields for a new account, or a repeat of an
earlier row's e-mail, phone or account („Повтаря ред N“). `POST /judges/import`
`{ create, existing }` then takes the rows the preview let through: it makes
each new account with `createSignInAccountFn` and gives every account the
juror's role if it lacks it. Both refuse at once with 409
`JurorRoleNotFoundError` when there is no such role. Logto is not
transactional, so each row stands alone: the response lists `created` (with
the passwords, returned once), `existing` and `failed` (`who` and `message`);
an account made whose role could not be given is in both `created` and
`failed`. The history keeps only the new accounts' names and the existing ids.
The SPA's dialog (`ImportJurorsDialog`) then offers the passwords as a CSV
(`Име, Фамилия, Имейл, Парола`, made in the browser) and the jury assignments
of everyone added.

**Jury assignments** are made by `POST /events/:eventId/jury/assignments`
`{ assignments: [{ jurySubject, categoryId, subcategoryId?, phaseId? }] }`
(`assignJuryFn`, one transaction): one from the „Разпредели“ form, many from
the import dialog. An assignment that already exists is not made twice. The
history shows one line per assignment (`objectDetails`: „juror → category ·
subcategory · phase“).

## Adding an external satellite (M2M contract)

Only after the module-vs-service test passes. The inbound contract already
exists: `TokenVerifier` resolves a `"service"` principal, and `requireScopes`
guards the read endpoints (see `docs/logto-setup.md`).

- **Transport:** REST/JSON over HTTPS, `Bearer` token.
- **Token:** OAuth2 client-credentials from the shared Logto tenant; audience =
  the core API resource; permissions = least-privilege reads (`service:read-registrations`,
  `service:read-scores`). Each satellite gets its **own** M2M app.
- **Direction:** satellites call the core (**pull**). The core never calls
  satellites — it stays ignorant of them, which is what keeps extensibility
  clean. If a satellite must _react_ to core changes, start by polling; add a
  webhook/outbox only when latency demands it.
- **Payloads:** the core returns **references** (ids, `logto_subject`), not
  embedded profiles. Consumers resolve identity from Logto themselves (keeps PII
  ownership in one place). See `core/ports/services/outbound-service-directory.ts`
  for the outbound-read pattern a satellite uses against the core.
- **Versioning:** treat the satellite-facing read routes as a published contract;
  version them and make additive changes only.

## Consequences

- **Positive:** one deploy, one CI path, real transactions across the core, and
  minimal operational/cognitive overhead — matching a 1–3 person team. New event
  features are either a cheap internal module or a cleanly-decoupled satellite.
- **Negative / watch-list:**
  - The monolith can rot if modules reach across each other. _Mitigation:_ the
    lint boundary above; cross-domain access only through ports.
  - A shared database can tempt cross-domain FK joins. _Mitigation:_ keep FKs
    within a domain; cross-domain access goes through repository ports in `app/`.
  - The SPA is co-shipped in the API image, so a frontend-only change redeploys
    the backend. Accepted for now (simpler); revisit only if it becomes painful.

```
