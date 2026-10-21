# Logto setup — registration service

This service is a **stateless Logto resource server** (validates incoming
access-token JWTs, never issues user tokens or holds sessions) **and a
machine-to-machine (M2M) client** of Logto's Management API (to read participant
data via the ParticipantDirectory port). Login/token issuance happen client ↔
Logto directly; the only token this service *obtains* is its own M2M token.

> **This project uses self-hosted Logto**, run locally via `docker-compose.yml`
> (see [running-locally.md](./running-locally.md)). Nothing in the code is
> cloud- or self-hosted-specific: every endpoint is derived from
> `LOGTO_ENDPOINT`, so pointing it at a Logto Cloud tenant URL works too. The
> **only** self-hosted-specific value is `LOGTO_MANAGEMENT_API_RESOURCE` (see
> below).

## Environment

| Variable | Purpose |
|---|---|
| `LOGTO_ENDPOINT` | Logto core endpoint. Self-hosted local: `http://localhost:3001`. Cloud: `https://<tenant>.logto.app`. |
| `LOGTO_API_RESOURCE` | The registration API **resource indicator** — the expected token `aud`. |
| `LOGTO_M2M_CLIENT_ID` | This service's machine-to-machine application id. |
| `LOGTO_M2M_CLIENT_SECRET` | Its M2M application secret. |
| `LOGTO_MANAGEMENT_API_RESOURCE` | Management API indicator. **Self-hosted (default tenant): `https://default.logto.app/api`** — a reserved indicator, *not* your URL. Cloud: `${LOGTO_ENDPOINT}/api`. |

### Self-hosted specifics

- **Endpoints are identical to Cloud**, just under your own origin: issuer
  `${LOGTO_ENDPOINT}/oidc`, JWKS `${LOGTO_ENDPOINT}/oidc/jwks`, token
  `${LOGTO_ENDPOINT}/oidc/token`, Management API base `${LOGTO_ENDPOINT}/api`.
- **Management API indicator gotcha:** on self-hosted, the default tenant's
  Management API resource is the fixed string `https://default.logto.app/api`
  even though your instance runs at `http://localhost:3001`. Use that literal
  value for `LOGTO_MANAGEMENT_API_RESOURCE`.
- **Admin Console** runs at `${ADMIN_ENDPOINT}` (compose maps it to
  `http://localhost:3002`); the core/OIDC API is at `http://localhost:3001`.
- **Split-horizon (only when you containerize the backend later):** tokens carry
  the issuer from Logto's `ENDPOINT` (`http://localhost:3001`). A backend running
  in the same Docker network reaches Logto at `http://logto:3001`, which won't
  match that issuer. Keep the host-run setup for now, or align `ENDPOINT` and the
  backend's `LOGTO_ENDPOINT` (e.g. via a shared hostname) in Phase 5.

Derived (not configured): issuer `${LOGTO_ENDPOINT}/oidc`, JWKS
`${LOGTO_ENDPOINT}/oidc/jwks`. On each request the service validates the token's
**issuer, audience, expiry, and signature** (via JWKS). No secrets are needed to
validate tokens — only the public JWKS, fetched and cached automatically.

## 1. Register the API resource

Logto Console → **API resources** → create one whose **indicator** equals
`LOGTO_API_RESOURCE` (e.g. `https://api.selia.example/registration`). The
indicator is an identifier, not a URL that must resolve.

## Access model (important)

Not everything is scope-gated. The endpoints fall into four tiers:

- **Public (no token):** participant statistics — confirmed **and** waitlisted —
  for open and closed events (`GET /events/:idOrSlug/statistics`), the
  confirmed-registration counter shown on every contest page
  (`GET /events/:idOrSlug/confirmed-count`, cached 30s server-side / 60s in the
  browser),
  infrastructure health probes (`GET /health`), and the API docs
  (`GET /openapi.json`, `GET /docs`). Anyone can browse, logged in or not — no
  scope, no role.
- **Any logged-in user (no scope):** self-registration
  (`POST /events/:id/registrations`), cancellation of their own registration
  during the registration period (`POST /events/:id/registrations/me/cancel`),
  Bulgarian company lookup for invoice generation
  (`GET /invoice/company-details/:companyEik`), filling in their own missing
  personal details (`PATCH /me/profile` — details that are already set can't be
  changed, 409), and storing a teacher's subject (`PUT /me/teacher-subject`).
  Being an authenticated **user** principal is enough (service/M2M tokens are
  rejected). **Participants need no Logto role.**
- **Authenticated principal (default auth gate, no specific scope):**
  open event catalog, event reference data, category templates, and logistics questions
  needed during the authenticated registration wizard and operational views:
  `GET /events`, `GET /events/:id`, `GET /events/:eventId/categories`,
  `GET /categories/:categoryId/subcategories`,
  `GET /events/:eventId/transport-options`, `GET /schools`,
  `GET /schools/cities`, and the caller's own data: `GET /me`,
  `GET /me/registrations`, `GET /me/profile`, `GET /me/participant-code`, and
  `GET /me/account/linking`.
- **Scoped (roles required):** admins, operational staff and other services only — see below.
  Specifically, administrative catalog templates (`GET /event-types`, `GET /event-types/:typeId/categories`,
  `POST/PATCH/DELETE /event-types/*`, `POST /schools`, `PATCH /schools/:id`) require `manage:events`.
  The all-event picker (`GET /admin/events`) accepts either `manage:events` or
  `manage:turn-in`, so submission-desk staff can reach their dedicated page.
  `GET /accounts/empty` is available to any principal with
  `manage:events` or `manage:registrations`; it excludes subjects registered as
  participants or guardians, including cancelled registrations, and all users
  holding any Logto user role.
  The scoring board (`GET /scoring/overview`,
  `GET /events/:eventId/scoring-board`) accepts either `manage:scores` (a
  juror: only their assigned scopes, only while the event runs) or
  `manage:events` (an organizer: every category, any time).

### Accommodation & logistics: capability scoping, not row scoping

The four operational views (admin / hotel / bus / admissioner) get **four
separate scopes**, but **none of them is restricted to a particular hotel or
coach**. A hotel account can read and edit rooms in *every* hotel of the event;
the hotel selector in the UI is a filter, not a permission boundary. There is
deliberately no user→hotel binding table.

What the scopes do separate is *capability*: a coach conductor cannot mark people
arrived, an admissioner cannot rewrite rooms, and neither can run the placement
algorithm. The one shared read is
`GET /events/:eventId/accommodation/participants`, which all four roles reach via
`requireAnyScope(...)` (one-of) rather than `requireScopes(...)` (all-of) — the
views render the same population with different columns.

Some writes are intentionally shared, because more than one desk legitimately
performs them: `…/attendance-intent`, `…/call-status` and `…/note` (admin,
hotel, admissioner — any of `manage:accommodation`,
`manage:accommodation:rooms`, `manage:arrivals`), and `…/payment` (admin,
hotel, bus).

See `docs/accommodation-phase0.md` for the reasoning and the open questions.

So a brand-new Logto user can browse events and register themselves immediately;
you only assign roles to **admins** and **service** apps.

## 2. Define scopes (permissions) on the API resource

> A redesign of these scopes into `<module>:<function>` permissions is agreed but
> not implemented — see [permissions-plan.md](./permissions-plan.md). The table
> below is what the code enforces today.

| Scope | Grants |
|---|---|
| `read:registrations` | Read registrations over M2M (other services / admin). |
| `read:scores` | Read a registration's score (judges / M2M). |
| `manage:events` | Create and update events (copying hotels at creation via `copyHotelsFromEventId` additionally needs `manage:accommodation`); administer categories and per-event transport option groups; list all events; list empty accounts (`GET /accounts/empty`, one-of with `manage:registrations`); in the scoring module, open every category's board with all jurors' scores (`GET /scoring/overview`, `GET /events/:eventId/scoring-board`, one-of with `manage:scores`), watch live presence and changes on `/ws/scoring`, and correct a juror's existing scores (`PUT /registrations/:registrationId/scores/jurors/:jurySubject`). Does **not** allow permanent event deletion. |
| `delete:events` | Delete an empty event (0 participants) with name confirmation. |
| `manage:registrations` | Browse event participants (`GET /events/:eventId/participants`), export them to Excel (`GET /events/:eventId/export/participants[/schema]`), cancel registrations, edit registrations (`PATCH /registrations/:id`), and correct a participant's Logto personal details (`PATCH /registrations/:id/profile`); list empty accounts (`GET /accounts/empty`, one-of with `manage:events`). |
| `manage:turn-in` | View the minimal participant-code/name submission roster (`GET /events/:eventId/turn-ins`) and set or clear a registration's server-timestamped work-submission marker (`PATCH /registrations/:id/turn-in`). Independent of `manage:scores` and `manage:registrations`; also permits the all-event picker (`GET /admin/events`). |
| `manage:scores` | Create/update scores while the event runs (auto-saved drafts and finishing), open the scoring board of an assigned category (`GET /scoring/overview`, `GET /events/:eventId/scoring-board`, one-of with `manage:events`), mark an assigned participant's work turned in while the event runs (`POST /registrations/:registrationId/scoring/turn-in`; clearing it stays with `manage:turn-in`), import one automatic criterion from CSV (`POST /events/:eventId/scores/import`), and connect to the ephemeral judge collaboration WebSocket at `/ws/scoring` (judges; organizers with `manage:events` may connect too, as watchers). |
| `write:scores:external` | Ingest automatic scores over M2M (Git Gate / Moodle). |
| `manage:accommodation` | Administer accommodation & logistics: hotel/room/coach inventory (incl. copying an event's hotels and rooms from another event, `POST /events/:eventId/hotels/copy-from/:sourceEventId`), travel groups, run and commit placement. |
| `manage:accommodation:rooms` | Hotel reception: create rooms and set who sleeps in them. |
| `manage:boarding` | Bus staff: mark participants aboard a coach. |
| `manage:arrivals` | Admissioner desk: set arrival status and record badge handovers. |
| `read:accommodation` | Read the accommodation projection (other services / read-only consumers). |
| `read:audit` | Browse the audit trail of write requests (`GET /audit-log`) and list who appears in it (`GET /audit-log/actors`). |

(Reading events requires an authenticated principal — no special administrative scope is needed.)

Authentication is **global and default-deny**: one middleware verifies the
token once, then a gate rejects any route that is not on an explicit public
allowlist unless a principal was resolved (401). Scoped routes then check the
token's `scope` claim (`requireScopes(...)`) and self-registration uses
`requireUser()` (any user); the public catalog is reachable because it is on
the allowlist. So a newly-added route is protected unless it is deliberately
listed as public. All in `src/http/middleware/auth-middleware.ts`
(`createAuthentication`, `createAuthGate`, `requireScopes`, `requireUser`).
The separate `/ws/scoring` upgrade performs the equivalent token verification
and accepts `manage:scores` (a juror) or `manage:events` (an organizer, who
watches every participant) before accepting a socket; the browser passes the
API-resource access token in the `selia-scoring` WebSocket subprotocol handshake.

## 3. Roles → scope mapping

Only these need roles (participants need none):

| Role | Scopes |
|---|---|
| Organizer / Admin | `manage:events`, `manage:registrations`, `manage:turn-in`, `manage:scores`, `manage:accommodation`, `read:audit` (+ `read:registrations`, `read:scores`, `read:accommodation` if desired) |
| Event deletion administrator | Every scope assigned to Organizer / Admin, plus `delete:events`. |
| Judge | `read:registrations`, `read:scores`, `manage:scores` |
| Work-submission desk | `manage:turn-in` |
| Hotel reception | `manage:accommodation:rooms` |
| Bus staff | `manage:boarding` |
| Admissioner (arrivals desk) | `manage:arrivals` |
| Service consumer (other microservice, M2M) | `read:registrations`, `read:scores`, `read:accommodation` |
| Automatic scoring service (Git Gate / Moodle, M2M) | `write:scores:external` |

The three operational roles are expected to be **shared accounts** (one login per
desk, as the legacy system used), but nothing in the model assumes it — assigning
the same role to individual staff users works unchanged and gives better audit
trails, since every write is recorded in the audit log with the acting subject
(see "Audit trail" in [architecture.md](./architecture.md)).

Assign the admin role to your organizers in the Logto console. The mapping lives
in Logto, not in code.

### Permanent event deletion

`DELETE /events/:id` is deliberately **not** part of normal event management.
The route requires `delete:events`, while create/update and normal event
configuration remain under `manage:events`. The currently configured Logto user
role for deletion carries the regular administrator scopes plus `delete:events`;
the ordinary Organizer / Admin role must not receive that additional scope. The
role's display name is a Logto-console choice — the stable contract enforced by
the application is the `delete:events` scope.

The deletion action is intentionally hidden from the events list and appears
only in an event's **Settings → Опасна зона** for a principal whose token has
`delete:events`. Before the API accepts the request, the caller must submit the
exact current event name and a trimmed deletion reason of 10–500 characters.
The backend checks both values itself; hiding the UI is only an additional
usability safeguard. The reason is not stored on any domain row, but the
request (including the typed name and reason) is recorded in the audit log
like every other successful write.

To configure another environment or a new deletion administrator in Logto:

1. Open **API resources** and select the registration API resource.
2. Ensure the `delete:events` permission exists.
3. Create or update a **User** role containing every needed administrator scope
   plus `delete:events`.
4. Assign that role only to approved people; do not add `delete:events` to the
   ordinary Organizer / Admin role.
5. Sign out and sign in again so the user's access token carries the updated
   scope.

The frontend requests `delete:events` with the other registration API scopes,
but a request does not grant a permission: the Logto role assignment controls
which scopes appear in the token.

## 4. Applications

- **Frontend SPA** (Phase 5): a Single-Page App application running the
  Authorization Code + PKCE flow via the Logto SDK. Configure redirect URIs and
  grant it access to the API resource + scopes. The backend never sees
  credentials.
- **Machine-to-machine app** (this service): create a M2M application; put its id
  and secret in `LOGTO_M2M_CLIENT_ID`/`LOGTO_M2M_CLIENT_SECRET`. Grant it access
  to the **Logto Management API** (for the ParticipantDirectory and the
  empty-accounts listing of user profiles, creation times and role memberships).
  It obtains its own token via the client-credentials grant at `${LOGTO_ENDPOINT}/oidc/token`.
  Other microservices that call this service's read endpoints use their **own**
  M2M apps, granted `read:registrations` / `read:scores` on this API resource.

### Consuming participant data (ownership)

Participant identity/profile is owned by Logto. This service reads it on demand
through the `ParticipantDirectory` port (Management API, M2M) and never stores it
as source of truth. Its `registrations` read endpoints return the `logto_subject`
reference only — they do **not** embed or proxy profile data. Consumers needing
participant details fetch them from Logto directly.

### Outbound access to other services (future)

Data owned by other microservices (teams, hotel rooms, …) is read over REST with
M2M auth through outbound ports (see `core/ports/services/outbound-service-directory.ts`),
never by reaching into another service's database. Concrete clients are added
when those services exist.

## 5. Social connectors (GitHub + Discord)

Configured entirely in Logto; the backend is unaffected (it only validates the
resulting tokens).

**GitHub**
1. GitHub → Settings → Developer settings → OAuth Apps → New OAuth App.
2. Authorization callback URL: `${LOGTO_ENDPOINT}/callback/<connector-id>`
   (Logto shows the exact value when you add the connector).
3. Copy Client ID + Client Secret.
4. Logto Console → Connectors → Social → add **GitHub**, paste credentials.

**Discord**
1. Discord Developer Portal → New Application → OAuth2.
2. Add redirect: `${LOGTO_ENDPOINT}/callback/<connector-id>`.
3. Copy Client ID + Client Secret; scopes `identify email`.
4. Logto Console → Connectors → Social → add **Discord**, paste credentials.

Enable both connectors in the sign-in experience. Password + GitHub + Discord are
then offered on Logto's hosted sign-in/register page.

## 6. Self-service account linking (Account API)

The SPA has a **“Свързани профили” (Linked accounts)** section at `/account` where
a signed-in user links/unlinks GitHub and Discord themselves, using Logto's
**Account API**. Prerequisites, in the Logto Console / SPA app:

- **Account API on.** Console → **Sign-in & account → Account center**: toggle
  **Enable Account API** and set field permissions:
  - **Edit:** **Email address**, **Phone number**, and **Social identities**.
    Email and phone changes use Logto's verification-code flow; social
    identities use the linking flow below.
  - **Read-only:** **Name**, **Profile** (given/middle/family name, birthdate,
    gender), **Username**, **Avatar**, and **Custom data**. Participants can't
    change their personal details themselves — corrections go through the
    organisers. This backend writes them with the Management API instead: the
    first registration fills in missing details (`PATCH /me/profile`, which
    refuses to change a set field and writes through Logto's merging
    `PATCH /api/users/:id/profile` — `PATCH /api/users/:id` would replace the
    whole profile), organisers may correct a registered participant's personal
    details with `PATCH /registrations/:id/profile`, `PUT /me/teacher-subject` stores
    `customData.teacherSubject`, and each registration mirrors the participant's
    5-digit code into `customData.participantCode` (best-effort; our database
    stays the source of truth).

  With any of these on **Edit**, a signed-in participant could change the field
  by calling the Account API (`PATCH /api/my-account`) directly with their own
  token, bypassing this backend.
  If Account API or social editing is off, the backend reports
  `available: false` and the SPA shows a “not enabled” notice instead of social
  link buttons.
- **`Identities` and `CustomData` user scopes.** The SPA requests
  `UserScope.Identities` and `UserScope.CustomData` (plus `Profile`, `Email`,
  `Phone`) — see `frontend/src/infrastructure/auth/logtoConfig.ts`. These are
  OIDC **user** scopes, not API-resource scopes, so they're not in the scope
  table above. The Account API is called with the **no-resource** access token
  (`getAccessToken()`), distinct from the registration API-resource token.
- **Redirect URI.** The social-link handshake returns to the SPA at
  `${origin}/account/link-callback` — add it to the SPA application's allowed
  redirect URIs alongside `${origin}/callback`.
- **Identity verification.** Linking/unlinking and changing an email or phone
  are *sensitive* changes: Logto requires the user to re-verify (password,
  email code, or SMS code) to mint a `logto-verification-id`. A new email or
  phone is then verified with a second code before it is bound. The code paths
  need working email/SMS connectors; the password path needs the user to have
  a password. The `/account` UI offers whichever methods the account supports.

### Why one read is proxied through this backend

The two operations split by CORS, so they hit Logto differently:

- **Discovery** — *is linking enabled, and which connectors exist?* Logto exposes
  this only on its `.well-known/{account-center,sign-in-exp}` endpoints, which are
  **same-origin only** (no CORS headers). A browser SPA on another origin can't
  read them. So this service reads them **server-to-server** and re-exposes the
  reduced result at **`GET /me/account/linking`** → `{ available, connectors }`
  (see `AccountCenterDirectory` + `me-routes.ts`). This is the one place the
  backend is involved; it holds no secrets (the well-known endpoints are public)
  and validates nothing new.
- **The sensitive calls** — verify identity, link, unlink — go **client → Logto
  directly**. That Account API surface (`/api/my-account`, `/api/verifications/*`)
  *is* CORS-enabled for first-party origins, so the browser can call it.

The client flow: read `GET /me/account/linking` (this backend) to render the
section → `POST /verifications/{password|verification-code}` (prove identity) →
`POST /verifications/social` (authorization URI, redirect to the provider) → on
return `POST /verifications/social/verify` then `POST /my-account/identities` with
the `logto-verification-id` header. Unlink is `DELETE /my-account/identities/:target`
with the same header. Everything after the first step is direct to Logto.

## How validation works here

`createLogtoTokenVerifier` (`src/infrastructure/auth/logto-token-verifier.ts`)
uses `jose` to fetch the JWKS and verify issuer/audience/expiry/signature,
resolving a token to a typed `Principal { type, subject, scopes, clientId }`.
The global `createAuthentication` middleware puts the principal on the request
context (invalid tokens are treated as anonymous), the default-deny gate blocks
non-public routes without one, and `requireScopes`/`requireUser` enforce
authorization. Invalid/missing/expired → 401; under-scoped or wrong principal
type → 403. Unhandled domain errors are mapped to their HTTP status by a single
`app.onError` handler in `src/http/create-app.ts` (which also logs them).
