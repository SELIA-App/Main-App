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
   **permissions/scopes**: `read:events`, `read:registrations`,
   `write:registrations`, `manage:events`, `manage:registrations`.

2. **This service's M2M app** — *Applications → Create → Machine-to-machine*,
   name it e.g. `registration-service`. Copy its **App ID / App Secret** into
   `LOGTO_M2M_CLIENT_ID` / `LOGTO_M2M_CLIENT_SECRET`. Give it access to the
   **Logto Management API** (assign the built-in M2M role that grants the
   Management API `all` scope). This lets the ParticipantDirectory read users.

3. **A test consumer M2M app** — create another Machine-to-machine app, e.g.
   `test-consumer`. Create a **role** granting `read:events` + `read:registrations`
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

## 4. Migrate + seed + run

```bash
bun run db:migrate     # apply migrations to the registration db
bun run db:seed        # sample school + open event with categories + a registration
bun run dev            # start the API on http://localhost:3000 (hot reload)
```

## 5. Test

**Health (public):**

```bash
curl -i http://localhost:3000/
# 200 {"status":"ok"}
```

**Rejected without a token:**

```bash
curl -i http://localhost:3000/events
# 401 Unauthorized
```

**M2M read endpoints** — get a token for the test-consumer app, then call:

```bash
cd backend
export M2M_CLIENT_ID=<test-consumer app id>
export M2M_CLIENT_SECRET=<test-consumer app secret>
export M2M_SCOPE="read:events read:registrations"
TOKEN=$(bun run scripts/get-m2m-token.ts)

curl -s -H "Authorization: Bearer $TOKEN" http://localhost:3000/events
curl -s -H "Authorization: Bearer $TOKEN" http://localhost:3000/registrations/<id>
curl -s -H "Authorization: Bearer $TOKEN" http://localhost:3000/events/<eventId>/registrations
```

**Under-scoped → 403:** request a token with only `M2M_SCOPE="read:events"` and
call `/registrations/<id>` — you'll get `403 Forbidden`.

**Participant directory / user endpoints** (`/me`, `/me/profile`) need a **user**
access token, which comes from the browser Auth Code + PKCE flow (frontend,
Phase 5). The M2M paths above exercise the resource-server, scope, and
Management-API wiring end to end without a browser.

## Handy

```bash
bun run build          # typecheck
docker compose logs -f logto
docker compose down          # stop (keeps data)
docker compose down -v       # stop + wipe all data (fresh Logto + db)
```
