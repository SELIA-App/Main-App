# Scoring frontend — follow-up / pickup notes

_Last updated: 2026-07-07._

Handoff for continuing the scoring **frontend**. The scoring **backend** is complete
(all 5 phases) and merged to `main`; this doc captures what's wired on the frontend,
the one thing currently blocking end-to-end jury scoring, and the remaining work.

## Status snapshot

| Item | State |
|---|---|
| Scoring backend (domain, engine, jury scoring, results, external ingest) | ✅ merged to `main` (PR #3, squashed) |
| Jury scoring UI (Score button + dialog on Participants tab) | ✅ merged to `main` (PR #3) |
| SPA requests `read:scores` / `manage:scores` | ✅ merged to `main` (PR #4) |
| Jury-assignment admin UI | ❌ not built — **this is the current blocker** |
| Config surface (pointStep / maxExaminers / topN / phases) | ❌ deferred |
| Results / ranking views | ❌ deferred |
| Result exports (CSV / Excel / PDF) | ❌ deferred |

## What works today

1. **Score button** appears on the Participants tab (`/admin/events/$eventSlug/participants`)
   for any user whose token carries `manage:scores`.
   - Precondition: the user's Logto role must **grant** `manage:scores` (Organizer/Admin
     or Judge, per [`logto-setup.md`](./logto-setup.md)), and they must **sign out/in once**
     after PR #4 so a fresh token carries the newly-requested scope.
2. Clicking it opens `ScoreParticipantDialog`, which calls `GET /registrations/:id/scoring`.

## Current blocker: "Not assigned to score this participant"

Opening the dialog returns **403** unless the logged-in judge has a `jury_assignment`
row for that participant's category (and matching subcategory, if the assignment is
subcategory-scoped). This is intentional access control — a judge only scores
categories they're assigned to. **There is no UI to create assignments yet**, so the
dialog is a dead end until one exists (or a row is inserted manually).

### Unblock a single judge right now (manual, for testing)

The endpoint already exists: `POST /events/:eventId/jury` (requires `manage:events`).
Body: `{ "jurySubject": "<judge Logto user id>", "categoryId": "<uuid>", "subcategoryId": null }`.

Concrete values for the current dev event (`selia-it-2026`):

- `eventId` = `00000000-0000-4000-8000-000000000001`
- `categoryId` (Програмиране) = `00000000-0000-4000-8000-000000000002`
- judge subject: the logged-in user's Logto id — for the self-registered test user it's
  `logto-user-id` (confirm via `GET /me` → `principal.subject`).

```bash
# TOKEN = an access token for a user with manage:events on the API resource
curl -X POST http://localhost:3000/api/events/00000000-0000-4000-8000-000000000001/jury \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"jurySubject":"logto-user-id","categoryId":"00000000-0000-4000-8000-000000000002","subcategoryId":null}'
```

After that row exists, the dialog loads the criteria and Save/Finish work.

## Recommended next task: jury-assignment admin UI

Make assignments manageable in the app instead of by hand. The backend is ready —
this is frontend-only.

**Backend endpoints (all require `manage:events`):**
- `GET  /events/:eventId/jury` — list assignments for the event
- `POST /events/:eventId/jury` — create `{ jurySubject, categoryId, subcategoryId }`
- `DELETE /jury/:id` — remove one

**Frontend to add (mirror the existing scoring gateway pattern):**
- Gateway methods + hooks (see [`application/scoring.ts`](../../frontend/src/application/scoring.ts)
  and [`gateways.ts`](../../frontend/src/infrastructure/http/gateways.ts) for the shape).
- A section on the **Scoring tab** (or a new **Jury** tab in
  [`EventScopeLayout.tsx`](../../frontend/src/ui/components/admin/EventScopeLayout.tsx)):
  list assignments, add (judge + category + optional subcategory pickers), remove.
- Judge picker caveat: judges are Logto users. There's no "list judges" endpoint today —
  simplest v1 is a free-text Logto user-id input; a nicer version needs a directory
  lookup endpoint (not built).

## Full deferred frontend backlog

1. **Jury-assignment admin UI** (above) — unblocks the whole jury flow.
2. **Scoring config surface** — edit `pointStep`, `maxExaminers`, `topN`, phases per
   event/category/subcategory. Backend: `GET /events/:eventId/scoring-config`,
   criteria/phases CRUD under `manage:events` in
   [`scoring-config-routes.ts`](../src/http/routes/scoring-config-routes.ts).
   Note: criteria are currently synced from `category.scoreTemplate` via the bridge
   ([`syncCriteriaFromTemplate.ts`](../src/app/scoring/syncCriteriaFromTemplate.ts)),
   so decide whether the config UI edits the template or the criteria rows directly.
3. **Results / ranking views** — read-only, backend ready under `read:scores`:
   `GET /events/:eventId/categories/:categoryId/results` and
   `GET /events/:eventId/subcategories/:subcategoryId/results`
   ([`scoring-results-routes.ts`](../src/http/routes/scoring-results-routes.ts)).
   Returns participants, per-criterion breakdown, official/pending, dense rank, top-N.
4. **Exports** (CSV/Excel/PDF) — presentation concern; do after ranking views exist.

## Reference: jury scoring endpoints (already consumed by the UI)

All require `manage:scores` + a jury assignment; see
[`scoring-routes.ts`](../src/http/routes/scoring-routes.ts):
- `GET  /registrations/:id/scoring` — scoring context (criteria + own values + config)
- `GET  /registrations/:id/my-scores`
- `POST /registrations/:id/scores` — save draft (validated vs max + point step)
- `POST /registrations/:id/scores/finish` — finish (all criteria required; examiner cap)

## Ops notes

- **Migrations are healthy for CI/CD.** All scoring schema is one migration
  `0007_scoring_domain` on top of the team's `0004`–`0006`; `drizzle-kit check` passes,
  `schema.ts` has zero drift, and a clean `0000→0007` apply is idempotent.
- **Local dev DB** was reset on 2026-07-07 to clear a pre-rebase migration divergence
  (drop/recreate the `registration` DB only; `logto` DB untouched; schools reseed via
  migration `0002`). If `db:migrate` ever fails locally with "type ... already exists",
  the local history has diverged again — reset the same way.
- The stale remote branch `scoring-service-phase-1` (recreated by an accidental push
  after PR #3 merged) can be deleted from the GitHub UI; it's fully merged.
