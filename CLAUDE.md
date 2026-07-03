# Agent rules — SELIA registration service

## Documentation must stay in sync with the code

Docs are part of the change, not an afterthought. **Whenever you change something
that is documented, update the docs in the same change** so they are never stale.
The docs are treated as verifiable against the code — a doc that contradicts the
code is a bug.

### What this covers (non-exhaustive)

| If you change… | Also update… |
|---|---|
| Logto scopes, roles, or what a route requires (`requireScopes` / `requireUser` / public) | `backend/docs/logto-setup.md` — its scope table must match the scopes actually enforced in `backend/src/http/middleware/auth-middleware.ts` + the route files |
| Env vars or their meaning (`backend/src/config/env.ts`, logger `LOG_*`, etc.) | `.env.example`, `backend/.env.example`, `frontend/.env.example`, and any doc referencing them |
| Run/deploy commands, ports, Docker/compose behavior | `backend/README.md`, `backend/docs/running-locally.md`, `docker-compose.yml` comments |
| npm scripts (add/remove/rename) | the script table in `backend/README.md` |
| Endpoints (add/remove/change auth tier) | `backend/docs/architecture.md`, `backend/docs/logto-setup.md` |
| Bounded contexts / entities / data model | `backend/docs/architecture.md` |
| The DB seed / migrations that carry reference data | the "getting started" / seeding notes in `backend/README.md` + `backend/docs/running-locally.md` |

### Rules of thumb

- Keep the authoritative lists accurate: the `logto-setup.md` scope table = the
  scopes enforced in code; env docs = `env.ts`; the scripts table = `package.json`.
- If a change makes a doc example wrong (a command, a scope, a curl), fix the
  example — don't leave it dangling.
- Prefer updating an existing doc over creating a new one; don't create docs that
  weren't requested.
- If you genuinely can't finish a doc update, **call it out explicitly** in your
  summary rather than leaving silent drift.
- When you spot pre-existing doc drift while working nearby, fix it or flag it.
