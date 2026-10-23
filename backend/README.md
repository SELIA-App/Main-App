# Registration service

Backend for the SELIA school-competition registration domain. It is one of
several microservices (registration, hotel accommodation, team management, tests,
git gate) that communicate over REST — there is no shared database; each service
owns its domain data.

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

## Configuration

All config is via environment variables (validated at startup in
`src/config/env.ts`) — see [`.env.example`](./.env.example). No secrets are
committed. Logging is configured with `LOG_LEVEL` (`debug`|`info`|`warn`|`error`,
default `info`) and `LOG_FORMAT` (`json`|`pretty`; defaults to `pretty` locally
and `json` when `NODE_ENV=production`).
