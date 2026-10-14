# Scoring frontend — reference & remaining work

_Last updated: 2026-07-07._

The scoring **backend** is complete (all 5 phases) and the **frontend** now covers the
full core flow: jury scoring, a dedicated judge view, jury-assignment admin, scoring
config, and results with CSV export. This doc is the map of what exists and what's left.

## What's built

| Area | Where | Access |
|---|---|---|
| Jury scoring dialog | `ScoreParticipantDialog`, opened from the Participants tab **and** the judge view | `manage:scores` + a jury assignment |
| **Judge view** | `/scoring` (top-level, own sign-in) → `JudgeScoringPage` | `manage:scores` |
| **Work submission** | `/scoring/turn-in` inside the scoring module → `TurnInPage`; includes its own event selector | `manage:turn-in` (independent of `manage:scores`) |
| **Jury-assignment admin** | `/admin/events/$slug/jury` → `JuryAssignmentsPage`; assignments may target one phase or all phases | `manage:events` |
| **Scoring config** (pointStep/maxExaminers/topN + phases, selected current phase, including a Top-N-only flag, + criteria summary) | `/admin/events/$slug/scoring` → `EventScoringPage` | `manage:events` |
| **Results / ranking + CSV** | `/admin/events/$slug/results` → `ResultsPage` | `read:scores` |

### Backend endpoints these consume
- Jury scoring: `GET/POST /registrations/:id/scoring|scores|scores/finish` (`manage:scores`)
- Judge queue: `GET /me/scoring-queue` (`manage:scores`) — assigned participants, grouped
  by event, each with a `todo|draft|finished` state (blind: identified by code), plus
  the event's nullable current phase and each participant's completed-juror count;
  participants at `maxExaminers` are read-only for jurors who have not finished them
- Work submission: `GET /events/:id/turn-ins` and
  `PATCH /registrations/:id/turn-in` (`manage:turn-in`) — minimal named roster
  and the server-timestamped submission toggle
- Judge directory: `GET /judges` (`manage:events`) — users whose role grants `manage:scores`
- Jury assignments: `GET/POST /events/:id/jury`, `DELETE /jury/:id` (`manage:events`)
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
- Gateways: `scoring-gateway` (+`getQueue`), `scoring-admin-gateway`, `scoring-results-gateway`
- Hooks: `application/scoring.ts` (+`useScoringQueue`), `application/scoringAdmin.ts`,
  `application/scoringResults.ts`
- Entities: `core/entities/scoring.ts`; routes in `infrastructure/http/routes.ts`

## Preconditions to use it (unchanged Logto setup)

1. A judge's Logto role must **grant `manage:scores`** (see `logto-setup.md`).
2. Sign out/in after any scope change so the token carries it.
3. An organizer must **assign the judge** to a category on the Jury tab before they can
   score those participants (otherwise the dialog returns 403 "Not assigned").

## Still deferred / possible next steps

- **Subcategory-level config** — the config UI edits category-level settings only; the
  backend supports subcategory scope (`upsertConfig` takes `subcategoryId`).
- **Relational criteria editing** — criteria are still edited via the category
  `scoreTemplate` (the bridge syncs them); the Scoring tab only *summarizes* them.
- **Phase assignment for criteria** — phases can be created, but assigning a criterion to
  a phase isn't surfaced (criteria come from the scoreTemplate, which has no phase field).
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
