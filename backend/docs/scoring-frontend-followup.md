# Scoring frontend — reference & remaining work

_Last updated: 2026-10-21._

> **Historical permission names.** This document predates the permissions
> redesign: names such as `manage:accommodation` or `manage:scores` are the old
> scopes. What each route requires now is in [logto-setup.md](./logto-setup.md);
> the old → new mapping is in [permissions-plan.md](./permissions-plan.md) §4.

The scoring **backend** is complete (all 5 phases) and the **frontend** now covers the
full core flow: jury scoring from a per-category scoring board, jury-assignment admin,
scoring config, and results with CSV export. This doc is the map of what exists and what's left.

## What's built

| Area | Where | Access |
|---|---|---|
| Jury scoring panel (auto-saved drafts, 2 s after the last edit and on close; then „Приключи“) | `ScoreParticipantSheet`, opened from the scoring board and the admin Participants tab | `manage:scores` + a jury assignment, only while the event runs |
| **Scoring board** | `/scoring/:eventSlug/table` → `ScoringBoardPage`: the running event's short name, one tab per assignment (hidden when there is one), every participant of the tab by code + name (given name, father's initial, family name), own scores, jury average total, total; search (Ctrl/⌘+F), sort by code/total (URL), „Само неоценени от мен“, rows sharing a total > 0 tinted per group; not-turned-in rows are dimmed and a juror can mark them turned in (confirmed). Outside the event's run jurors see „Няма активно състезание“ with the reason | `manage:scores` |
| **Organizer review on the board** | same page: a tab per scored category, per-criterion averages, expandable rows with every assigned/scoring juror and their values, „Коригирай“ panel (`CorrectJurorScoresSheet`) — also outside the event's run. Kept current by polling `…/scoring-board/changes` every 10 s: changed rows highlighted, „Активност на живо“ feed (`ScoringActivityFeed`); „Разширен изглед“ (`?expanded=true`) gives the table the whole workspace | `manage:events` |
| **Work submission** | `/scoring/:eventSlug/turn-in` → `TurnInPage` (the event from the shared picker): only registrations with a category, a tab per category plus „Всички“ (a „Категория“ dropdown on a phone), search, subcategory filter, chips „Непредадени“ / „Предадени“ / „Предали, без пристигане“; a table on a computer, one card per participant with a full-width toggle on a phone | `manage:turn-in` (independent of `manage:scores`) |
| **Jury-assignment admin** | `/admin/events/$slug/jury` → `JuryAssignmentsPage`; assignments may target one phase or all phases | `manage:events` |
| **Scoring config** (maxExaminers/topN; the stored pointStep no longer bounds scores — jury values take at most one decimal + phases, selected current phase, including a Top-N-only flag, + criteria summary) | `/admin/events/$slug/scoring` → `EventScoringPage` | `manage:events` |
| **Results / ranking + CSV** | `/admin/events/$slug/results` → `ResultsPage` | `read:scores` |

### Backend endpoints these consume
- Jury scoring: `GET/POST /registrations/:id/scoring|scores|scores/finish` (`manage:scores`);
  writes only while the event runs (409 otherwise), a finished juror's scores are locked,
  and a submit that changes nothing is not audited; participants at `maxExaminers` are
  read-only for jurors who have not finished them
- Board: `GET /scoring/overview` and `GET /events/:eventId/scoring-board?categoryId=[&subcategoryId=]`
  (`manage:scores` or `manage:events`); juror turn-in:
  `POST /registrations/:registrationId/scoring/turn-in` (`manage:scores`); organizer
  correction: `PUT /registrations/:registrationId/scores/jurors/:jurySubject` (`manage:events`)
- Work submission: `GET /events/:id/turn-ins` and
  `PATCH /registrations/:id/turn-in` (`manage:turn-in`) — minimal named roster
  and the server-timestamped submission toggle
- Judge directory: `GET /judges` (`manage:events`) — users whose role grants `manage:scores`
- Jury assignments: `GET/POST /events/:id/jury` (the GET also names every assigned person, with `isJuror`), `DELETE /jury/:id` (`manage:events`)
- Config: `GET/POST /events/:id/scoring-config`; the nullable current phase is
  set with `PATCH /events/:id`; phases `GET/POST /events/:id/phases`,
  `PATCH/DELETE /phases/:id` (`manage:events`)
- A current phase marked `topNOnly` restricts judge queues, direct scoring, and
  the ranked result block to the tie-inclusive Top-N computed from earlier-phase
  scores. Scores from that phase can reorder the frozen qualifiers but cannot
  change membership. The results table and CSV still include everyone, with the
  frozen Top-N first and all other participants afterward.
- Results: `GET /events/:id/categories/:cid/results`, `.../subcategories/:sid/results`
  (`read:scores`) — now also returns `registrations: {id, code}[]` for display

### Frontend data layer
- Gateways: `scoring-gateway` (`getOverview`, `getBoard`, `boardChanges`, `markTurnedIn`,
  `correctJurorScores`), `scoring-admin-gateway`, `scoring-results-gateway` — all on the
  typed Hono RPC client (`infrastructure/http/apiClient.ts`)
- Hooks: `application/scoring.ts` (`useScoringOverview`, `useScoringBoard` — loaded
  once, their own saves refresh it at once; `useScoringBoardLiveChanges` — polls the
  changed rows every 10 s through `useLiveChanges`, puts them in place for
  `useLiveHighlight`, and collects the organizer activity feed), `application/scoringAdmin.ts`,
  `application/scoringResults.ts`
- Entities: `core/entities/scoring.ts`; board helpers (search/sort/ties/URL state) in
  `ui/lib/scoringBoard.ts`

## Preconditions to use it (unchanged Logto setup)

1. A judge's Logto role must **grant `manage:scores`** (see `logto-setup.md`).
2. Sign out/in after any scope change so the token carries it.
3. An organizer must **assign the judge** to a category on the Jury tab before they can
   score those participants (otherwise the board has no tab for it and scoring returns 403).
4. The event needs `startsAt`/`endsAt`: jurors can only score between them.

## Still deferred / possible next steps

- **Subcategory-level config** — the config UI edits category-level settings only; the
  backend supports subcategory scope (`upsertConfig` takes `subcategoryId`).
- **Phase assignment for criteria** — phases can be created, but the category dialog
  that edits criteria (name, max points, automatic) has no phase field.
- **Excel / PDF exports** — only CSV is implemented (client-side, from the results view).
- **Participant-group / team-scoring UI** — backend ready (`participantGroupFns` + routes);
  no UI to create groups or assign registrations.
- **Judge directory quality** — `GET /judges` resolves roles→scopes→users on every call;
  fine for small orgs, could be cached if the tenant grows.

## Ops notes

- **Migrations are CI/CD-safe.** Scoring schema is one migration `0007_scoring_domain` on
  top of the team's `0004`–`0006`; `drizzle-kit check` passes, zero drift, idempotent apply.
- **Local dev DB**: if `db:migrate` fails locally with "type ... already exists", the local
  history diverged — drop/recreate the `registration` DB only (`logto` untouched), re-migrate
  (schools reseed via `0002`).
