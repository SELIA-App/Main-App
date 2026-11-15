# Registration service

Backend of SELIA, the event registration and on-site operations system
(registration, accommodation, logistics, schedule, scoring, protocols and
awards). Other systems (for example an automated scoring service) integrate with
it over REST using machine-to-machine tokens.

This service **owns events and registrations (enrollments)** and is authoritative
for them. It is **not** the login endpoint: identity and participant profile data
are owned by **Logto**; this service is a stateless resource server plus a
machine-to-machine consumer of Logto's Management API.

## Stack

- **Runtime:** Bun · **HTTP:** Hono · **DB:** Postgres (Drizzle)
- **Auth & identity:** Logto (stateless JWT validation via JWKS; M2M from day one)
- **Architecture:** clean architecture — frameworks confined to the outer layers
  behind interfaces defined by inner layers.

## Architecture

```
src/
  core/            entities + ports (no framework imports)
    entities/      Event, Category, Registration, School, base
    ports/         DatabaseService, repositories (generic + per-aggregate),
                   TokenVerifier, ParticipantDirectory, hosts
  app/             use cases (dependency-injected functions)
  http/            Hono app, middleware (auth, rate-limit, provisioning), routes
  repositories/    adapters over the DatabaseService (generic-repository pattern)
  infrastructure/  Drizzle (schema, client, migrator, DatabaseService impl),
                   Logto (token verifier, M2M token, ParticipantDirectory)
  services/        concrete service singletons wired from env
  bootstrap/       composition root
  config/          env validation
```

Data access goes through a generic `DatabaseService`; repositories are built with
`getGenericRepository(table, databaseService)` and extended with domain queries.
Participant identity/profile is read on demand through the `ParticipantDirectory`
port (Logto) — only the Logto subject is stored locally.

## Getting started

Full walkthrough (self-hosted Logto + Postgres via Docker): see
[`docs/running-locally.md`](./docs/running-locally.md). Logto setup (API resource,
scopes, roles, connectors): [`docs/logto-setup.md`](./docs/logto-setup.md).

```bash
# from the repo root: docker compose up -d   (Postgres + Logto)
cp .env.example .env      # then fill the Logto M2M credentials
bun install
bun run db:migrate        # applies schema + seeds the school and hotel catalogs
bun run dev               # http://localhost:3000
```

## API documentation (OpenAPI)

The HTTP API is self-documenting. The OpenAPI 3.1 document is **generated from the
routes** — each route's `describeRoute(...)` annotation plus the Zod schemas in
`core` — so it cannot drift from the code. Two endpoints (both public, mounted
under `/api`):

| Endpoint | What |
|---|---|
| `GET /api/openapi.json` | The OpenAPI 3.1 document |
| `GET /api/docs` | Interactive reference UI (Scalar) |

With the server running, open <http://localhost:3000/api/docs>. When you add or
change a route, update its `describeRoute(...)` in the same edit; the annotation
helpers live in [`src/http/openapi/`](./src/http/openapi).

## Frontend types (Hono RPC)

Route files export `xRoutes(deps)` factories that return a **chained**
`new Hono<AppEnv>()…`; [`create-app.ts`](./src/http/create-app.ts) composes them
with chained `.route()` and exports the resulting `ApiType`. That type is bundled
into a single committed declaration the SPA consumes via its Hono RPC client
(`hc<ApiType>`), so frontend calls are type-checked against these routes.

After changing any route or schema, run `bun run gen:api-types` to refresh
[`frontend/src/generated/api-types.d.ts`](../frontend/src/generated/api-types.d.ts)
and commit it; `bun run gen:api-types:check` gates freshness in CI.

## Scripts

| Script | Purpose |
|---|---|
| `bun run dev` | Start with hot reload |
| `bun run start` | Start the server |
| `bun run build` | Typecheck the whole project, tests included (`tsc --noEmit`) |
| `bun run gen:api-types` | Regenerate the frontend Hono RPC types (`frontend/src/generated/api-types.d.ts`) from the routes — run after changing any route/schema |
| `bun run gen:api-types:check` | CI freshness gate: fails if the committed RPC types are stale |
| `bun run db:generate` | Generate a Drizzle migration from the schema |
| `bun run db:migrate` | Apply migrations (needs only `DATABASE_URL`); includes the school- and hotel-catalog seeds |
| `bun run db:studio` | Open Drizzle Studio |
| `bun run logto:setup` | Make Logto sign-up require a verified e-mail (sign-in experience) |
| `bun run logto:permissions` | Create the permissions and roles of `docs/logto-setup.md` §2–§3 on the API resource (additive, idempotent) |
| `bun run logto:test-users --env <name>` | Create staff test accounts per role (`jury01.<name>.test@example.org`, …), optionally in a Logto organization (`--org-id`); writes the credentials to the gitignored `.test-users/` and, with `--vaultwarden`, a Vaultwarden import — see `docs/logto-setup.md` §3 |
| `bun test` | Run the test suite (uses `bun:test`) |

### Copy an event between databases

`node scripts/copy-event.mjs` (repo root, plain Node, not a `bun run` script) copies one
whole event from a source Postgres straight into a target Postgres, e.g. from production into
a test environment to rehearse pending migrations on real data. It uses this package's `postgres`
dependency (resolved from `backend/node_modules`; run `bun install` here first, or set
`NODE_PATH`), and the table graph is discovered from the foreign keys, so new tables are covered.

```sh
SOURCE_DATABASE_URL=… TARGET_DATABASE_URL=… node scripts/copy-event.mjs --event <id-or-slug>          # dry run
SOURCE_DATABASE_URL=… TARGET_DATABASE_URL=… node scripts/copy-event.mjs --event <id-or-slug> --apply  # write
# optional: --new-slug <slug>  --reassign-clashing-codes  --exclude-table event_team_members
```

- Dry run is the default: it prints the table classification, per-table row counts and warnings, and writes nothing. `--apply` writes in one target transaction (all or nothing). The source is read in one read-only `REPEATABLE READ` transaction.
- Refuses: same server+database; `--apply` when the target host or database name contains `prod`; applied migrations that differ between the two databases (no override; bring the target to the source's migration state first, then run the pending migrations afterwards); shared rows missing on the target; a taken `--new-slug`. Only host and database are printed, never a URL or password.
- Everything owned by the event gets new UUIDs (also inside text/jsonb such as `registrations.cancellation_reason`, `transportation_options`, audit rows). Logto subjects are unchanged; no Logto roles are copied (the event team and jury assignments, which are lists of subjects, are; exclude the team with `--exclude-table event_team_members`).
- `schools`, `hotels` and `event_types` are not copied. The ids of migration-seeded schools and hotels are random per database, so the copy re-points to the target's row with the same `instid` / `name` / event-type `name`. Event-type template categories are matched by (type, slug). A missing one stops the run.
- `participants`: a person already on the target is never modified (the copied registrations take the target's code); a new person is inserted with the source code; a code already used by someone else on the target stops the run unless `--reassign-clashing-codes` allocates a new 5-digit code (the code mirrored in Logto `customData` is then not updated).
- It copies personal data between environments; only use it where that is permitted.
- `scripts/copy-event-test.sh` is the end-to-end test (two throwaway Postgres containers on tmpfs, removed afterwards).

## Configuration

All config is via environment variables (validated at startup in
`src/config/env.ts`) — see [`.env.example`](./.env.example). No secrets are
committed. Logging is configured with `LOG_LEVEL` (`debug`|`info`|`warn`|`error`,
default `info`) and `LOG_FORMAT` (`json`|`pretty`; defaults to `pretty` locally
and `json` when `NODE_ENV=production`).
