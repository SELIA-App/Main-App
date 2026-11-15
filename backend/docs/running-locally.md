# Running & testing locally

The backend runs on the host with Bun; its dependencies (Postgres + self-hosted
Logto) run via Docker Compose. The co-shipped app image is Phase 5.

## Prerequisites

- [Bun](https://bun.sh) 1.3+
- Docker + Docker Compose

## 1. Start dependencies

From the repository root:

```bash
docker compose up -d
```

This starts:

| Service | URL | Purpose |
|---|---|---|
| `db` (Postgres) | `localhost:5433` | registration data (`registration` db) + Logto's db (`logto`) |
| `logto` | `http://localhost:3001` | OIDC / token / Management API |
| `logto` admin | `http://localhost:3002` | Logto Admin Console |
| `adminer` | `http://localhost:8080` | optional DB browser |

First boot seeds the Logto schema (a few seconds). Check readiness:

```bash
curl -s http://localhost:3001/oidc/.well-known/openid-configuration | head -c 200
```

## 2. Configure Logto (one-time, in the Admin Console)

Open `http://localhost:3002` and create the initial admin account. Then:

1. **API resource** — *API resources → Create*. Set the **indicator** to match
   `LOGTO_API_RESOURCE` (e.g. `https://api.selia.local/registration`). Add
   **permissions**: every name in the permission table of
   [logto-setup.md](./logto-setup.md) §2 (`events:admin`, `system:admin`,
   `scoring:jury`, `service:read-registrations`, …) — the authoritative set
   enforced in code (`src/core/permissions.ts`).

2. **This service's M2M app** — *Applications → Create → Machine-to-machine*,
   name it e.g. `registration-service`. Copy its **App ID / App Secret** into
   `LOGTO_M2M_CLIENT_ID` / `LOGTO_M2M_CLIENT_SECRET`. Give it access to the
   **Logto Management API** (assign the built-in M2M role that grants the
   Management API `all` scope). This lets the ParticipantDirectory read users.

3. **A test consumer M2M app** — create another Machine-to-machine app, e.g.
   `test-consumer`. Create a **role** granting `service:read-registrations` + `service:read-scores`
   on the registration API resource and assign it to this app. You'll use its
   id/secret to call the read endpoints below.

4. *(Optional, for user login later)* Social connectors — see
   [logto-setup.md](./logto-setup.md) for GitHub + Discord. User tokens require
   the frontend Auth Code + PKCE flow (Phase 5).

## 3. Configure the backend

```bash
cd backend
cp .env.example .env
# edit .env: paste LOGTO_M2M_CLIENT_ID / LOGTO_M2M_CLIENT_SECRET and confirm
# LOGTO_API_RESOURCE matches the indicator you created.
bun install
```

`LOGTO_MANAGEMENT_API_RESOURCE` stays `https://default.logto.app/api` for
self-hosted (the reserved indicator — not your URL).

## 4. Migrate + run

```bash
bun run db:migrate     # apply migrations (schema + school/hotel catalog seeds) to the registration db
bun run dev            # start the API on http://localhost:3000 (hot reload)
```

The school catalog (~2700 schools) is seeded by migration `0002_seed_schools`,
so it is always present after `db:migrate` — no separate seed step. Migration
`0014_schools_instid` then backfills each seeded school's НЕИСПУО institution code
(`schools.instid`, the institution id in the public register of the
Ministry of Education — see `dev-resources/schools/README.md`), and
`0015_schools_registry_fields` moves each school's type into the `schools.type`
column and drops the old `school_types` table. Migration `0017_seed_hotels`
seeds the hotel catalog with three example hotels (Алфа, Бета, Гама); a hotel's capacity and rooms
are per event and are set — or copied from another event — in the
accommodation module (`/accommodation/:slug/hotels`). Migration `0025_backfill_arrived_from_attended` gives every registration that was
marked `attended` an `arrived_at` on its logistics row (idempotent), and
`0026_drop_registrations_attended` then drops the column: arrival is the single
source. Event types, categories, events, and participants are created through
the app.

## 5. Test

The API is served under `/api` (matching the co-shipped image).

**Health (public):**

```bash
curl -i http://localhost:3000/api/health
# 200 {"status":"UP","commit":"dev",...}
```

**API docs (public):** browse the interactive reference at
<http://localhost:3000/api/docs>, or fetch the raw spec:

```bash
curl -s http://localhost:3000/api/openapi.json | head -c 200
```

**Rejected without a token:**

```bash
curl -i http://localhost:3000/api/events
# 401 Unauthorized
```

**M2M read endpoints** — get a token for the test-consumer app, then call:

```bash
cd backend
export M2M_CLIENT_ID=<test-consumer app id>
export M2M_CLIENT_SECRET=<test-consumer app secret>
export M2M_SCOPE="service:read-registrations service:read-scores"
TOKEN=$(bun run scripts/get-m2m-token.ts)

# The event/category catalog is public — no token needed:
curl -s http://localhost:3000/api/events
# Registration reads require service:read-registrations:
curl -s -H "Authorization: Bearer $TOKEN" http://localhost:3000/api/registrations/<id>
curl -s -H "Authorization: Bearer $TOKEN" http://localhost:3000/api/events/<eventId>/registrations
```

**Under-scoped → 403:** request a token with no scopes (`M2M_SCOPE=""`) and
call `/registrations/<id>` — you'll get `403 Forbidden`.

**Participant directory / user endpoints** (`/me`, `/me/profile`) need a **user**
access token, which comes from the browser Auth Code + PKCE flow (frontend,
Phase 5). The M2M paths above exercise the resource-server, scope, and
Management-API wiring end to end without a browser.

## Co-shipped image (frontend + backend in one)

For a production-like run, one image builds the SPA and serves it alongside the
API (API under `/api`, SPA with client-route fallback). It's an opt-in compose
profile so the deps-only dev workflow above is unaffected.

```bash
# root .env (see .env.example): VITE_LOGTO_APP_ID, LOGTO_M2M_CLIENT_ID, LOGTO_M2M_CLIENT_SECRET
docker compose --profile app up -d --build
# → http://portal.localhost:3000 and http://backoffice.localhost:3000  (SPA)
#   http://localhost:3000/api/health
```

The `app` service reaches Logto in-network (`LOGTO_ENDPOINT=http://logto:3001`)
but validates the public issuer (`LOGTO_ISSUER=http://localhost:3001/oidc`) that
browser-obtained tokens carry — that's the split-horizon fix. Migrations run on
startup (`MIGRATE_ON_STARTUP=true`). The SPA's Logto config is baked at build
time from the `VITE_*` build args. Don't run the backend dev server on :3000 at
the same time.

### Deploying the image

The same root `Dockerfile` is what you deploy: build it with the `VITE_*` build
args for your Logto tenant (they are compiled into the SPA), and run it with the
runtime environment variables from the root [`.env.example`](../../.env.example)
(`DATABASE_URL`, `LOGTO_*`, …) on any host that runs containers. It serves the
API under `/api` and the SPA on port 3000 and applies pending migrations on
startup (`MIGRATE_ON_STARTUP=true`). Postgres and Logto are separate services
you provide.

## Handy

```bash
bun run build          # typecheck (backend or frontend)
docker compose logs -f logto
docker compose --profile app logs -f app
docker compose down          # stop (keeps data)
docker compose down -v       # stop + wipe all data (fresh Logto + db)
```
