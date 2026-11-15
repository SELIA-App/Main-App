# Registration frontend

Single-page app for SELIA: a participant registration form and an
admin area (create events/categories, browse participants). Talks to the
[backend](../backend) over REST and authenticates against self-hosted Logto.

## Stack

- **Vite + React + TypeScript**, **Tailwind v4** + shadcn-style components
- **TanStack Query** (server state) + **TanStack Router**
- **Logto React SDK** — Authorization Code + PKCE (login/registration happen
  client ↔ Logto directly)

Styled with Sofia Sans, a blue primary color and five category colors (theme tokens in `src/index.css`).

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
bun run dev               # http://portal.localhost:5180 and http://backoffice.localhost:5180
```

### Two apps on two domains

The SPA is two apps told apart by the host name's first label: the **portal**
(`portal.…`: `/register`, `/me`) for participants and the **backoffice**
(`backoffice.…`: `/`, `/events`, `/system`, `/accommodation`, `/logistics`,
`/scoring`) for staff. `/account`, `/callback`, `/styleguide` and `/preview`
work on both. In production the two hosts are e.g. `portal.example.org` / `backoffice.example.org`;
locally open `http://portal.localhost:5180` or
`http://backoffice.localhost:5180` (Chrome and Firefox resolve `*.localhost`
on their own; for curl or another browser add both names to `/etc/hosts`).
Plain `localhost:5180` redirects to the portal, and a path of the other app
redirects to this app's start page (`SUBDOMAIN_CONFIGS` in
`src/ui/router.tsx`). `subdomainHref` (`src/ui/hooks/useSubdomain.ts`) links
across to the other app on the same deployment.

Each domain is its own browser origin, so the SPA keeps a token store per
domain; the Logto session itself is shared, so signing in on the second app
does not ask for the password again.

The dev server proxies `/api` → `http://localhost:3000` (the backend), so it's
same-origin in the browser (no CORS).

## Logto SPA app (one-time)

In the Logto Admin Console (`http://localhost:3002`):

1. **Applications → Create → Single Page App**, name e.g. `registration-web`.
2. **Redirect URIs**, for **both** domains: `http://portal.localhost:5180/callback`,
   `http://portal.localhost:5180/account/link-callback`,
   `http://backoffice.localhost:5180/callback`,
   `http://backoffice.localhost:5180/account/link-callback` (the same four for
   the co-shipped image on `:3000`, and for the production domains).
3. **Post sign-out redirect URIs:** `http://portal.localhost:5180`,
   `http://backoffice.localhost:5180`.
4. **CORS allowed origins:** both origins (usually derived from the redirect
   URIs automatically).
5. Grant it access to the registration **API resource** and its scopes. The SPA
   requests `events:delete` too, but only users assigned the separate
   event-deletion role receive it; see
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
| `VITE_CONTACT_PHONE` | Optional organiser phone(s), comma-separated, shown under a participant's personal details; unset = hidden |
| `VITE_CONTACT_EMAIL` | Optional organiser e-mail(s), comma-separated; unset = hidden |
| `VITE_HELP_VIDEOS` | Optional registration help videos, `Title\|URL` entries separated by `;`; unset = the list is hidden |
| `SELIA_POSTHOG_DISABLE` | `"true"` turns PostHog off; `"false"` turns it on |
| `SELIA_POSTHOG_API_KEY` | PostHog public project key (`phc_…`); unset = PostHog off |
| `SELIA_POSTHOG_API_HOST` | PostHog ingestion host; defaults to posthog-js's default (US cloud) |

PostHog (session replay with participant data masked — rules in `src/infrastructure/analytics/privacy.ts` — + exception capture) is initialised in
`src/infrastructure/analytics/posthog.ts` and identifies sessions by the Logto
user `sub`. Like `VITE_*`, the `SELIA_POSTHOG_*` vars are inlined at build time.

## Scripts

| Script | Purpose |
|---|---|
| `bun run dev` | Dev server on :5180 (`portal.localhost` / `backoffice.localhost`) |
| `bun run build` | Typecheck + production build |
| `bun run preview` | Preview the production build |
| `bun run lint` | Lint with oxlint |
| `bun run test` | Run the unit tests in `tests/` (`node --test`; needs Node 22.18+ for `.ts` imports) |

## Staff guide articles

The backoffice guide uses one Markdown file per article under `content/guides/`.
Follow [the content authoring instructions](content/README.md) to add or edit an
article. Vite discovers the files and validates their frontmatter during build;
no catalog registration or API change is needed. `tooling/guide-content.ts`
compiles the Markdown into sanitized trees, search text and contents targets.
Only the generated catalog and tree renderer enter the browser bundle.
