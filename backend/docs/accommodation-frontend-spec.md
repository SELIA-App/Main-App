# Accommodation & logistics — frontend spec

**Status:** Ready to build against · **Date:** 2026-07-27 · Backend Phases 1–3 shipped.

> **Historical permission names.** This document predates the permissions
> redesign: names such as `manage:accommodation` or `manage:scores` are the old
> scopes. What each route requires now is in [logto-setup.md](./logto-setup.md);
> the old → new mapping is in [permissions-plan.md](./permissions-plan.md) §4.

The contract for the four operational views. Each section maps a screenshot from
the legacy system to the data it consumes, the endpoints it calls, the state
transitions it triggers, and its access scope.

Companion docs: [accommodation-phase0.md](./accommodation-phase0.md) (decisions +
open questions), [logto-setup.md](./logto-setup.md) (scopes), and the live
OpenAPI document at `GET /api/docs`.

---

## 0. What the frontend must know before anything else

**One read endpoint backs three of the four views.**
`GET /events/:eventId/accommodation/participants` returns the *whole* operational
population, each row carrying its profile, travel group, hotel, room, coach,
presence state and payment state. The admissioner desk, both bus screens and the
hotel participant table are the same list with different columns. Fetch it once
per view, cache it under one query key, and let the views project.

```ts
// One query key for all of them; each view selects the columns it renders.
queryKeys.accommodation.participants(eventId)
```

**Filtering and search are client-side.** The endpoint takes no filter params.
The population is a few hundred rows and every view filters on a different
combination (hotel, coach, boarding state, payment state, free text). If an event
ever grows past a few thousand participants this is the first thing to revisit.

**Presence is three facts, not one enum.** The API stores `willAttend`,
`boardedAt`, `arrivedAt` and returns a **derived** `logistics.status` of
`not_boarded | boarded | arrived | not_coming`. Render `status`; never recompute
it client-side, and never infer "not coming" from a cancelled registration —
they're different things (a participant who cancelled vs. a group leader saying
someone won't show).

**Names, phones and gender come from Logto**, embedded in each row's
`participant` / `guardian` fields. They can be `null` if a directory lookup fails
— every column that renders them needs an empty state. Nothing in this database
holds PII.

**Rooms are manual.** The algorithm places *groups into hotels* and stops. Room
assignment is entirely the hotel view's job. Don't build UI implying the system
will room people.

**Money is in scope but is not accommodation state.** Payment columns exist and
are writable, but the backend keeps them in their own table for later extraction.
Treat them as a separate concern in the UI too (their own component, their own
mutation) so a future move doesn't ripple.

### The shared row shape

```ts
interface OperationalParticipant {
  registration: Registration;   // code, grade, participationRole, category, transport, accommodation, status
  participant: ParticipantProfile | null;      // name parts, phone, gender, birthdate
  guardian: { subject: string; name: string | null; phone: string | null } | null;
  school: { id: string; name: string; settlement: string } | null;   // name = short name when set
  travelGroup: { id: string; name: string } | null;
  hotel: { eventHotelId: string; hotelId: string; name: string } | null;
  room: { id: string; label: string } | null;
  bus: { id: string; name: string } | null;
  logistics: {
    willAttend: boolean;
    boardedAt: string | null;
    arrivedAt: string | null;
    badgeIssuedAt: string | null;
    status: "not_boarded" | "boarded" | "arrived" | "not_coming";
  };
  payment: {
    accommodationStatus: PaymentStatus | null;   // null = "Изберете статус"
    transportStatus: PaymentStatus | null;
  };
}
```

`totals` ships alongside and already computes the KPI chips: `total`,
`willAttend`, `notComing`, `boarded`, `arrived`, `badgesIssued`,
`needAccommodation`, `organisedTransport`. Any KPI not in that list (e.g. the
payment-method breakdowns) is a client-side `reduce` over `participants`.

### Bulgarian labels for the enums

The API returns enum values; the UI owns the Bulgarian. Mapping used by the
legacy screens:

| `logistics.status` | Label |
|---|---|
| `not_boarded` | Не е качен |
| `boarded` | Качен |
| `arrived` | Дошъл |
| `not_coming` | Няма да дойде |

| `PaymentStatus` | Label |
|---|---|
| `cash` | Платил кеш |
| `cash_invoice` | Платил кеш (фактура) |
| `bank_transfer` | Банков път |
| `proforma` | Проформа фактура |
| `scholarship` | Стипендия |
| `paid_outbound` | Платил отиване |
| `paid_return` | Платил връщане |
| `null` | Изберете статус |

`paid_outbound` / `paid_return` are one-way fares, so they apply to
`transportStatus` only: `PATCH …/payment` rejects them for
`accommodationStatus` with a 400.

`transportationType`: `personal` → Собствен транспорт, `organized_sofia` →
Маршрут 1, `organized_plovdiv` → Маршрут 2.

---

## 1. Admissioner — `Регистратура`

**Screenshots 1–2.** The arrivals desk: issue badges, mark people present.

**Scope:** `manage:arrivals`.

### Consumes

`GET /events/:eventId/accommodation/participants`

| Column (screenshot) | Source |
|---|---|
| СТАТУС (editable dropdown) | `logistics.status` |
| ID | `registration.code` |
| ИМЕНА | `participant.name` (fall back to the name parts) |
| УЧИЛИЩЕ | `school.name` |
| КЛАС | `registration.grade` |
| ГРАД | `school.settlement` |
| ТЕЛЕФОН | `participant.phone` |
| КАТЕГОРИЯ | `registration.categoryId` → category name (from the categories endpoint) |
| ПРИДРУЖИТЕЛ | `guardian.name` + `guardian.phone` |
| АВТОБУС | `bus.name` |
| ХОТЕЛ | `hotel.name` |

KPI chips: `нерегистрирани` = `totals.total - totals.arrived`; `няма да дойдат` =
`totals.notComing`; `пътуват` = `totals.organisedTransport`; `регистрирани` =
`totals.arrived`.

Filters: hotel (`hotel.eventHotelId`), coach (`bus.id`), free text over names /
code / school — all client-side. Row tint follows `logistics.status`.

### Triggers

| Action | Call |
|---|---|
| Change the status dropdown | `POST /events/:eventId/participants/:registrationId/arrival` `{ status }` |
| Issue / un-issue a badge | `POST /events/:eventId/participants/:registrationId/badge` `{ issued }` |

Both return the updated `logistics` — patch the cached row rather than refetching
the whole list, so a desk scanning 500 people doesn't refetch 500 times.

**Behaviour to get right:** issuing a badge **also marks the participant
arrived** (the backend does this in one write). Don't send two calls, and do
expect the status chip to flip to `Дошъл` from a badge action.

Setting `not_coming` does **not** cancel the registration. If the UI has ever
implied that, it must not here.

### Badges

`badgeIssuedAt` tells you who has collected one. What the badge *carries* is
decided (name, `registration.code`, school, category, hotel, room, coach, plus a
scannable code encoding the participant code) but **printing is not implemented
server-side** — no template, no PDF endpoint. The frontend either renders it or a
print endpoint gets added; flag this before building the desk.

Scanning is worth designing for now: with a scannable participant code, boarding
and arrival both become scan → `POST`, which is the difference between a usable
desk and a queue.

---

## 2. Bus — `Качване в автобус`

One screen. The former `В автобуса` screen is merged into it; `/in-bus` redirects
here.

**Scope:** `logistics:admin` for every coach, `logistics:boarding` for the coach
the caller escorts. An escort does not get the coach filter.

### Consumes

`GET /events/:eventId/accommodation/participants`, filtered client-side to
`bus !== null` (and to one coach when a coach is selected), grouped by
`travelGroup`, leaders first and „Няма да дойде“ last within a group. Each group's
heading counts boarded, paid and not coming.

**Table** (wider screens) — columns: `Статус` (boarding toggle), `Плащане транспорт`
(editable, `payment.transportStatus` — one status the desks also write, so a
payment recorded in advance shows here), `Заявено плащане` (read-only, below),
`ID` (`registration.code`), `Имена` (with the coach, the staff note and
„Недовършена регистрация“), `Клас`, `Телефон`, `Обаждане`
(`logistics.logisticsCallStatus`), `Действия`. School, city, group and guardian
are in the participant card (`Детайли`).

**Phone** — one card per passenger with the same data, `Заявено плащане` right
above the payment dropdown. The call toggle has its status in small print under
it; holding it shows a longer explanation and does not change the status.

`Заявено плащане` is what the participant answered at registration for the
transport only: `registration.payment.all` when given as one answer, otherwise
`registration.payment.transport`, never the accommodation answer. It shows who
pays and, when answered, how (`declaredTransportPayment`).

KPI chips, counted over the rows shown and without those marked „Няма да дойде“:
`качили се`, `не са се качили`, `платили транспорт`, `неплатили`. `няма да дойдат`
is a chip of its own.

Filters: coach (`bus.id`), boarding state (including „Няма да дойдат“), payment
state, free text.

While open, the page polls `GET /events/:eventId/boarding/changes` every 10 s (see
"Live changes on the desks" in `architecture.md`).

### Triggers

| Action | Call |
|---|---|
| Mark aboard / correct a mis-scan | `POST /events/:eventId/participants/:registrationId/boarding` `{ boarded }` |
| Logistics' own call status | `PATCH /events/:eventId/participants/:registrationId/logistics-call-status` `{ callStatus }` |
| „Няма да дойде“ / undo it | `POST /events/:eventId/participants/:registrationId/not-coming` `{ notComing: true }` or `{ notComing: false, board }` |
| Set the transport payment | `PATCH /events/:eventId/participants/:registrationId/payment` `{ transportStatus }` |
| Substitute a student on the coach | `POST /events/:eventId/participants/:registrationId/substitute` (`at: "coach"`) |
| Complete a registration | `GET\|PUT /events/:eventId/participants/:registrationId/completion` |

`boarding` only touches the boarding stamp — it cannot clobber an arrival recorded
at the desk, and vice versa. Send only the payment field you own: omitting
`accommodationStatus` leaves the desks' value alone; `transportStatus` is shared
with the desks and the last write wins; sending `null` clears. While someone is marked „Няма да дойде“, boarding, the call
and the payment are locked until the mark is undone; only substitution stays.

**Not available to this role:** marking arrivals, editing rooms, running
placement. The API returns 403 — don't render the affordance.

`Експорт на транспорт` is a client-side CSV of the rows shown, on wider screens
only.

---

## 3. Hotel — `Участници`, `Хотели и групи`, `Групи за хотел`

**Screenshot 7 and the remaining images.** Reception: rooms and who sleeps in them.

**Scope:** `manage:accommodation:rooms`.

**Not scoped to one hotel.** This role sees every hotel in the event — the
`Участници ▾` / `Настаняване ▾` menus are filters over one dataset, exactly as the
legacy nav listing all four buckets implied. There is no "my hotel" endpoint
because there is no user→hotel binding.

### 3a. `Участници` — the flat table

Consumes the shared participant endpoint.

| Column | Source |
|---|---|
| КЛАС | `registration.grade`; the icon distinguishes `participationRole` |
| ИМЕ | `participant.name` (bold for non-students) |
| ПОЛ | `participant.gender` |
| УЧИЛИЩЕ - ГРАД | `school.name` + `school.settlement` |
| ТЕЛЕФОН | `participant.phone` |
| СТАЯ | `room.label` |
| НАСТАНЯВАНЕ | `registration.accommodationType` (select); under it `hotel.name`, or „Очаква разпределение“ when organised and `hotel === null` |
| ПЛАЩАНЕ - НАСТАНЯВАНЕ | `payment.accommodationStatus` |
| ТРАНСПОРТ | `registration.transportationType` |
| ПЛАЩАНЕ - ТРАНСПОРТ | `payment.transportStatus` |
| СТАТУС | `logistics.status` |
| ЩЕ ДОЙДЕ? | `logistics.willAttend` |

The nav's buckets (one per event hotel, then `Очаква разпределение` and
`Собствено`) are filters. `hotel === null` alone covers two different
situations, so the last two also read `registration.accommodationType`:
`Собствено` is `personal`, `Очаква разпределение` is `organized` with
`hotel === null`. A hotel bucket leaves out `personal` participants even when
their group is placed there — they take no bed from us.

**Triggers**

| Action | Call |
|---|---|
| ЩЕ ДОЙДЕ? toggle | `PATCH …/participants/:registrationId/attendance-intent` `{ willAttend }` |
| Accommodation payment | `PATCH …/participants/:registrationId/payment` `{ accommodationStatus }` |

### 3b. `Хотели и групи` — the board

`GET /events/:eventId/hotels/:eventHotelId/board` per hotel, or the admin-scoped
`GET /events/:eventId/accommodation/board` for all hotels at once.

Returns, per hotel: `capacity`, its placed `groups` (each with `group`, `members`,
`placement`) and its `rooms` (each with `occupants`).

Per the screenshots each group card shows the school(s), then
`Преподавател:` / `Родител:` / `Шофьор на групата:` with phones, then member
chips — red with `НЯМА ДА ДОЙДЕ` when `willAttend` is false. Derive the role
lines from `members[].participationRole`, joined to the shared endpoint's profile
data for names and phones.

> ⚠️ **`participationRole` has no `driver` value.** The enum is
> `student | teacher | director | parent | chaperone`, but the legacy data and this
> screen both show **`Шофьор на групата`** as its own role. Either the enum gains
> `driver` (a registration-module migration) or drivers register as `chaperone`
> and the label is lost. **Unresolved — decide before building the group card.**

The group card's swap icon (move a group to another hotel) is an **admin**
capability: `PATCH /events/:eventId/accommodation/placements/:travelGroupId`
requires `manage:accommodation`. The legacy hotel account could do it; under the
new scopes it cannot. Either render it only for admins or widen the scope
deliberately — don't leave a button that 403s.

### 3c. `Групи за хотел: X` — the room manager

Same board endpoint, plus:

| Action | Call |
|---|---|
| List rooms | `GET /events/:eventId/hotels/:eventHotelId/rooms` |
| Create room | `POST /events/:eventId/hotels/:eventHotelId/rooms` `{ label, capacity? }` |
| Rename / re-capacity | `PATCH /rooms/:roomId` |
| Delete room | `DELETE /rooms/:roomId` |
| Set occupants | `PUT /rooms/:roomId/occupants` `{ registrationIds }` |

`PUT …/occupants` **replaces** the list. Send the room's resulting membership, not
a diff. Anyone dropped becomes unroomed (they keep their hotel); anyone added is
moved out of whatever room they were in, since a participant occupies at most one
room. That makes drag-and-drop between rooms two `PUT`s — or one, if the
destination `PUT` is enough and the source room re-renders from the response.

Room labels are free text (`210`, `5//2`, `Къща 11-хол`) and unique per hotel — a
duplicate returns 409. `capacity` is nullable and **advisory**: exceeding it is a
warning the UI should show, never a blocked action.

Rooming requests ("да бъде настанен с …") currently live in free-text notes and
are **not modelled**. If the receptionist is expected to honour them, that field
has to be surfaced — [Q22](./accommodation-phase0.md) is still open.

---

## 4. Admin — inventory and the placement run

Not one of the four screenshotted views, but the frontend needs it: nothing else
creates hotels, coaches or placements.

**Scope:** `manage:accommodation`.

### Inventory

| Purpose | Call |
|---|---|
| Hotel catalog | `GET/POST /hotels`, `PATCH /hotels/:hotelId` |
| Hotels in this event | `GET/POST /events/:eventId/hotels`, `PATCH`/`DELETE …/:eventHotelId` |
| Copy hotels + rooms from another event | `POST /events/:eventId/hotels/copy-from/:sourceEventId` → `{ copied: { hotels, rooms } }` — only while the event has no hotels; otherwise **409** |
| Coaches | `GET/POST /events/:eventId/buses`, `PATCH`/`DELETE …/:busId` |
| Travel groups + members | `GET /events/:eventId/travel-groups` |
| Move someone between groups | `PATCH …/participants/:registrationId/travel-group` `{ travelGroupId \| null }` — a room outside the new group's hotel is released |
| Split members off into a subgroup | `POST …/travel-groups/:travelGroupId/split` `{ registrationIds, eventHotelId? }` → 201 `{ travelGroup }` — named `<name> (2)`, `(3)`, …; placed in the source's hotel unless `eventHotelId` is given (`null` = no hotel); deleted once empty |
| Staff note on a whole group | `PATCH …/travel-groups/:travelGroupId/note` `{ note \| null }` → `{ travelGroup }` — any of the three accommodation desks; blank clears it; every member's participant row carries it as `travelGroup.note` |
| Put someone on a coach by hand | `PATCH …/participants/:registrationId/bus` `{ busId \| null, pinned }` |

`capacity: null` means unbounded. Removing a hotel or coach that is still in use
returns **409** with a message naming the count — surface it and offer the fix
(move the groups first), don't retry.

Group rows are **synced on read**: `GET …/travel-groups` materialises a group for
any school that has appeared since last time. No "sync" button is needed.

### The placement run — the flow that matters

This is a two-step, explicitly reviewed operation. Building it as a single
"Distribute" button would throw away the entire point.

```
POST …/accommodation/placement-runs   { mode, assignBuses, respectBusCohesion }
      → 201 { run }  with run.diff — NOTHING has been written yet
   ── operator reviews run.diff ──
POST …/accommodation/placement-runs/:runId/commit    → applies it
POST …/accommodation/placement-runs/:runId/discard   → throws it away
```

`POST …/accommodation/placement-preview` computes the same diff **without even
storing a run** — use it for a live "what would happen if I changed capacity"
panel, and `placement-runs` for something the operator will actually commit.

**What the review screen must show** (all present in `run.diff`):

- `summary` — `groupsPlaced`, `groupsMoved`, `groupsUnchanged`, `groupsPinned`, and **`roomAssignmentsCleared`**. That last one is the destructive part: committing a move releases the movers' rooms. Show it prominently; it is the number the operator will regret not seeing.
- `hotelOccupancy` — `before` / `after` / `capacity` per hotel. This reproduces the legacy tool's key readout ("Current Beta occupancy / Occupancy after").
- `hotelChanges` — per group: name, size, from → to hotel, rooms cleared.
- `hotelRemovals` — groups losing their hotel because nobody in them needs a bed any more.
- `unplaceableGroups` — groups that fit nowhere, with a human-readable `reason`. **These are not errors and don't block a commit** — the rest still applies. Present them as work for the operator (raise capacity, move a pinned group, split manually).
- `busChanges` / `busRemovals` — coach moves, summarised per group.
- `diagnostics` — `studentOnlyGroups` (a school travelling with no adult — the legacy tool printed exactly this and the organizers relied on it), `crossBusGroups`, `unseatedRegistrationIds`.

**Run parameters**

| Param | Default | Meaning |
|---|---|---|
| `mode` | `incremental` | Keeps manual/pinned placements as fixed input. `reset` also clears pins — destructive, needs its own confirmation. |
| `assignBuses` | `true` | Also propose coach assignments. |
| `respectBusCohesion` | `true` | Groups sharing a coach must share a hotel. When false, the fill may separate them. |

`mode: "reset"` deserves a different-looking confirmation from a normal commit.
It discards operator decisions, which is the one thing the whole design exists to
protect.

**Manual override:** `PATCH …/accommodation/placements/:travelGroupId`
`{ eventHotelId, pinned }`. Recorded as `manual` + `pinned` (default true), so the
next incremental run treats it as fixed. The group's rooms in the old hotel are
cleared — warn before, as with a run.

**Take a group out of its hotel:** `DELETE …/accommodation/placements/:travelGroupId`
→ 204. The board's `Без настаняване` column: the placement is removed and the
members' rooms are cleared. Nothing is pinned, so a later run may place the group
again. Calling it for an unplaced group is a no-op.

`GET …/accommodation/placement-runs` lists runs newest-first with their stored
diffs: a free audit trail of who redistributed what and when.

---

## 5. Gaps to resolve before or during the build

Carried from Phase 0, each one visible in a screenshot:

| # | Gap | Blocks |
|---|---|---|
| **Driver role** | `participationRole` has no `driver`, but the hotel group card shows `Шофьор на групата`. Needs a registration-module enum change or an accepted loss of the label. | The group card (3b) |
| **Badge printing** | Decided *what* a badge carries and that issuance is persisted; no rendering/print endpoint exists. | The desk (1) |
| **Q22** | Rooming requests are free-text notes, not modelled. | Room manager (3c) |
| **Q3** | Whether rooms should ever be gender-separated automatically. Would need a bulk `gender` read from Logto. | Nothing yet — rooms are manual |
| **Hotel-account capabilities** | The legacy hotel account moved groups between hotels and edited payments. Under the new scopes it can edit payments but **not** move groups. | The swap icon (3b) |

Two conventions worth keeping as this gets built: patch cached rows from mutation
responses instead of refetching the whole list (these are high-frequency,
one-row-at-a-time screens), and treat every `403` as a UI bug — the scope split is
knowable up front, so an affordance that 403s should never have rendered.
