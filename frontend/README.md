# Registration frontend

Single-page app for SELIA registration: a participant registration form and an
admin area (create events/categories, browse participants). Talks to the
[backend](../backend) over REST and authenticates against self-hosted Logto.

## Stack

- **Vite + React + TypeScript**, **Tailwind v4** + shadcn-style components
- **TanStack Query** (server state) + **TanStack Router**
- **Logto React SDK** — Authorization Code + PKCE (login/registration happen
  client ↔ Logto directly)

Styled to match [example.org](https://example.org): Sofia Sans, blue primary, red
frame, five brand/category colors.

## Architecture (mirrors the backend)

```
src/
  core/            entities + ports (gateway interfaces) — no framework code
  infrastructure/  gateway impls over the Hono RPC client + Logto config
  services/        composition root (apiClient, gateways, query client)
  application/     TanStack Query hooks over the ports
  ui/              shadcn components, pages, router, layout, theme
  generated/       api-types.d.ts — backend ApiType for the RPC client (generated)
  config/          env validation
```

Data access goes through gateway ports; the gateways call a typed **Hono RPC
client** (`hc<ApiType>`, `infrastructure/http/apiClient.ts`) whose route shapes
come from the backend's exported `ApiType` — a committed declaration in
`src/generated/api-types.d.ts`, regenerated with `bun run gen:api-types` in
`backend/`. The bearer token is bridged from the Logto SDK at runtime
(`AuthBridge` in `App.tsx`), so the domain/data layers stay framework-agnostic.
(Logto's own Account API is reached separately via `logtoAccountClient`.)

When Logto rejects token renewal as unauthorized, or the backend returns 401,
the app replaces protected content with a session-expired screen. Its sign-in action
remembers the current path, query, and hash for the callback redirect. The
TanStack Query cache is cleared so stale private data is not shown after
reauthentication. A successful Logto callback clears the expired state before
returning to that path. If the sign-in redirect cannot start or its callback is
invalid, interrupted, or stale, the user gets a plain-language retry screen
instead of an endless loading state. Redirect storage failures safely fall back
to the app home page. Access-token acquisition is serialized across resources
and, where browser Web Locks are available, across tabs so Logto refresh-token
rotation cannot make concurrent calls invalidate each other. If Logto cannot
issue a token because of a temporary failure, the app stops the API request
before it can be mistaken for an expired session. Other API failures remain page-level errors; the
participant dashboard and registration detail never interpret a failed request
as empty data.

## Run

Prereqs: the backend running (`cd ../backend && bun run dev`) and Logto up
(`docker compose up -d` from the repo root). Then:

```bash
bun install
cp .env.example .env      # fill VITE_LOGTO_APP_ID (see below)
bun run dev               # http://localhost:5180
```

The dev server proxies `/api` → `http://localhost:3000` (the backend), so it's
same-origin in the browser (no CORS).

## Logto SPA app (one-time)

In the Logto Admin Console (`http://localhost:3002`):

1. **Applications → Create → Single Page App**, name e.g. `registration-web`.
2. **Redirect URI:** `http://localhost:5180/callback`
3. **Post sign-out redirect URI:** `http://localhost:5180`
4. **CORS allowed origins:** `http://localhost:5180` (usually derived from the
   redirect URI automatically).
5. Grant it access to the registration **API resource** and its scopes. The SPA
   requests `delete:events` too, but only users assigned the separate
   event-deletion administrator role receive it; see
   [the backend Logto setup guide](../backend/docs/logto-setup.md).
6. Copy the **App ID** into `VITE_LOGTO_APP_ID` in `.env`.

`VITE_LOGTO_API_RESOURCE` must match the API resource indicator the backend
validates (`LOGTO_API_RESOURCE`).

## Env

| Var | Purpose |
|---|---|
| `VITE_LOGTO_ENDPOINT` | Logto core, e.g. `http://localhost:3001` |
| `VITE_LOGTO_APP_ID` | The SPA application id from Logto |
| `VITE_LOGTO_API_RESOURCE` | The registration API resource indicator (token `aud`) |
| `SELIA_POSTHOG_DISABLE` | `"true"` turns PostHog off (staging); `"false"` on prod |
| `SELIA_POSTHOG_API_KEY` | PostHog public project key (`phc_…`); unset = PostHog off |
| `SELIA_POSTHOG_API_HOST` | PostHog ingestion host; defaults to posthog-js's default (US cloud) |

PostHog (session replay with masked inputs + exception capture) is initialised in
`src/infrastructure/analytics/posthog.ts` and identifies sessions by the Logto
user `sub`. Like `VITE_*`, the `SELIA_POSTHOG_*` vars are inlined at build time.

## Scripts

| Script | Purpose |
|---|---|
| `bun run dev` | Dev server on :5180 |
| `bun run build` | Typecheck + production build |
| `bun run preview` | Preview the production build |
| `bun run lint` | Lint with oxlint |
| `bun run test` | Run the unit tests in `tests/` (`node --test`; needs Node 22.18+ for `.ts` imports) |
