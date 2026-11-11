# Agent rules — SELIA registration service

## No "SELIA" on screen

"SELIA" is an internal name. It must never appear in anything users see on
screen: labels, headings, descriptions, messages, page titles, guide articles.
Technical identifiers that stay out of sight (storage keys, protocol names,
env vars, code comments) may keep it.

## Points are shown with two decimals

Every point value people read — on screen, in awards, in protocols and other
exports — has exactly two decimals („8,50“), through the one shared points
formatter; in Excel, points stay numbers formatted `0.00`. Inputs keep what was
typed. Places skip after a tie (1, 1, 3). See ADR 0016 and 0017.

## User-facing guide articles

Articles in Ръководство are for ordinary staff. Write natural Bulgarian about
the task and its visible results, using the labels shown on screen. Omit
implementation details and names such as Logto, APIs, databases and SELIA;
describe profiles and registrations without explaining the underlying storage.
Explain meaningful choices and required follow-up, not basic interface concepts
or internal data categories that do not help the reader complete the task.
Preserve approved article wording except for the changes explicitly requested.

## Documentation must stay in sync with the code

Docs are part of the change, not an afterthought. **Whenever you change something
that is documented, update the docs in the same change** so they are never stale.
The docs are treated as verifiable against the code — a doc that contradicts the
code is a bug.

### What this covers (non-exhaustive)

| If you change… | Also update… |
|---|---|
| Logto scopes, roles, or what a route requires (`requireScopes` / `requireUser` / public) | `backend/docs/logto-setup.md` — its scope table must match the scopes actually enforced in `backend/src/http/middleware/auth-middleware.ts` + the route files. Auth is **default-deny**: a new route is protected unless its method+path is added to the `PUBLIC_ROUTES` allowlist in `auth-middleware.ts` (see "Authentication & authorization" below) |
| Logto roles (`backend/scripts/setup-logto-permissions.ts`) or which permission shows a backoffice screen (the `visible`/`canAccess` predicates in the module layouts and `frontend/src/ui/lib/backofficeModules.ts`) | `backend/docs/roles-and-screens.md` (the handout for whoever assigns roles) and, for new roles, the `ACCOUNTS` list in `backend/scripts/create-test-users.ts` |
| Env vars or their meaning (`backend/src/config/env.ts`, logger `LOG_*`, etc.) | `.env.example`, `backend/.env.example`, `frontend/.env.example`, and any doc referencing them |
| Run/deploy commands, ports, Docker/compose behavior | `backend/README.md`, `backend/docs/running-locally.md`, `docker-compose.yml` comments |
| npm scripts (add/remove/rename) | the script table in `backend/README.md` |
| Endpoints (add/remove/change auth tier) | `backend/docs/architecture.md`, `backend/docs/logto-setup.md` — and the route's own `describeRoute(...)` OpenAPI annotation (see "Adding or changing an HTTP route" below) |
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

## Adding or changing an HTTP route

Every route in `backend/src/http/routes/**` is both **runtime-validated** and
**self-documented from the same Zod schemas**, so the OpenAPI document
(`GET /api/openapi.json`, browsable at `GET /api/docs`) never drifts from the
code. The same route types are **also** consumed by the frontend's Hono RPC
client, so the wire contract can't drift from the SPA either — which puts two
constraints on how routes are written:

- **Each route file exports a factory `xRoutes(deps)` that returns a single
  _chained_ `new Hono<AppEnv>()…` expression** (never mutate a passed-in `app`
  with separate `app.get(...)` statements — the chain's return type is what
  carries the route types). `create-app.ts` composes the factories with chained
  `.route()` and exports the resulting `ApiType`.
- **After changing any route or schema, run `bun run gen:api-types`** (in
  `backend/`) to refresh `frontend/src/generated/api-types.d.ts` and commit it.
  `gen:api-types:check` gates freshness in CI.

When you add or change a route, keep all of this in one change:

1. **Validate request bodies with `validateJson` (and query params with
   `validateQuery`), not manual `safeParse`/`c.req.query`.** Use the helpers from
   `backend/src/http/openapi/helpers.ts`:

   ```ts
   export function thingRoutes(dependencies: ServerDependencies) {
     return new Hono<AppEnv>()
       .post(
         "/things",
         describeRoute({ /* see step 2 */ }),
         requireScopes("events:admin"),       // or requireUser(); NO per-route authenticate
         validateJson(createThingBodySchema, "Invalid thing"),  // 400 → { message, issues }
         async (c) => {
           const body = c.req.valid("json");   // typed, already-validated
           // ...
         },
       );
       // chain further .get(...)/.post(...) calls here — do not break the chain
   }
   ```

   Do **not** add a `createAuthMiddleware`/`authenticate` middleware to a route —
   authentication is applied **once, globally** (see "Authentication &
   authorization"). A route only adds `requireScopes(...)` / `requireUser()` for
   its authorization tier; a public route adds neither **and** must be listed in
   `PUBLIC_ROUTES`.

   `validateJson` is `hono-openapi`'s OpenAPI-aware validator: it enforces the
   schema at runtime **and** auto-populates the operation's `requestBody` in the
   spec. Do **not** also add `requestBody` to `describeRoute` — the validator
   supplies it. Keep the standard 400 shape `{ message, issues }` (that's what
   the helper returns; pass a per-route message). Read validated data with
   `c.req.valid("json")` — never re-parse.

2. **Annotate every route with `describeRoute(...)`** (from `hono-openapi`) so it
   appears in the spec: a `tags` entry (use the `Tags` constants), a `summary`,
   `parameters` for path params (use `pathParam`), `security: bearer`
   for authenticated routes, and a `responses` map built with `jsonResponse` /
   `envelope` / `errors[...]` / `noContent`. For **query params, prefer
   `validateQuery(schema)`** — like `validateJson`, it validates at runtime, is
   what makes the RPC client accept `{ query: … }`, and auto-populates the query
   parameters in the spec, so don't also list them via `queryParam(...)`
   (`queryParam` is only for a query you deliberately don't validate). Response
   bodies reference the Zod
   entity schemas from `core`; shapes with no `core` counterpart get a doc-only
   schema in `backend/src/http/openapi/schemas.ts` (comment it with the TS type
   it mirrors).

3. **Reuse `core` Zod schemas** for request/response shapes — don't hand-write
   OpenAPI schema objects. This is what keeps the spec truthful.

4. **Report failures by throwing a `DomainError`, not with per-route
   try/catch.** Expected, caller-facing failures (validation, conflicts, missing
   resources, authorization) are modeled as classes that extend `DomainError`
   (`backend/src/core/errors.ts`), each fixing its HTTP `status`. The single
   `app.onError` handler in `backend/src/http/create-app.ts` maps them to the
   standard `{ message }` (or `{ message, issues }`) envelope and logs them; it
   turns anything else into a logged 500. So:
   - Throw domain errors from the use-case; let them propagate. Do **not** wrap
     handlers in `try/catch` to translate errors to status codes — that's the
     old pattern and is now dead weight.
   - A genuinely new failure mode gets a new `DomainError` subclass (with its
     `status`), colocated with the use-case that throws it — never a bare
     `throw new Error(...)` for a caller-facing condition (that becomes a 500).
   - The `describeRoute(...)` `responses` map still lists every status the route
     can return — keep it in sync with the errors the use-case can throw.

5. **Wrap multi-write use-cases in a transaction.** If a handler's use-case
   performs more than one write (or a read-then-write invariant), run it through
   the unit of work so it commits/rolls back atomically:

   ```ts
   const result = await dependencies.unitOfWork.run((scope) =>
     someUseCaseFn(payload, scope),          // scope = all repos on one tx
   );
   ```

   `scope` (`TransactionScope`) is a structural superset of any use-case's
   `Dependencies`, so pass it straight through — the use-case stays
   transaction-agnostic (don't inject `unitOfWork` into the use-case itself). For
   a read-then-write invariant (e.g. a cap/uniqueness check), pass
   `{ isolationLevel: "serializable" }` as the second arg (it is retried on
   serialization failures). For a single insert-or-update on a unique key, use a
   repository method backed by the atomic `upsertMerge` — never a
   find-then-`create`/`update`. Ports: `core/ports/services/{database-service,
   unit-of-work}.ts`; impl: `bootstrap/create-unit-of-work.ts` +
   `infrastructure/db/database-service.ts`.

6. **Update the endpoint docs** per the table above (`architecture.md`,
   `logto-setup.md` — especially the access-tier list and scope table if the auth
   tier changed).

The helpers live in `backend/src/http/openapi/`. There should be **no**
`schema.safeParse(await c.req.json())` in a route handler — that's the old
pattern; use `validateJson` instead. There should be **no** per-route
`try/catch` translating domain errors, and **no** per-route
`createAuthMiddleware`/`authenticate` — both are handled globally.

## Authentication & authorization

Authentication is **global and default-deny**, wired once in
`backend/src/http/create-app.ts`:

1. `createAuthentication` verifies the bearer token once and, if valid, puts the
   `Principal` on the context. An invalid/absent token is **not** rejected here —
   the request simply continues anonymously.
2. `createAuthGate` then **denies** any route whose method+path is not in the
   `PUBLIC_ROUTES` allowlist (in `backend/src/http/middleware/auth-middleware.ts`)
   unless a principal was resolved — returning 401.
3. `requireScopes(...)` / `requireUser()` add the per-route authorization tier on
   top (403 on failure).

Consequences for changing routes:

- **Never** re-instantiate `createAuthMiddleware`/`authenticate` in a route file
  (the function no longer exists). Routes only add `requireScopes`/`requireUser`.
- A **new route is protected by default.** To make one public, add its
  method + path (relative to the `/api` mount) to `PUBLIC_ROUTES` — a deliberate,
  reviewable one-liner — and give it no scope/user guard. Then update the
  access-tier list in `backend/docs/logto-setup.md`.
- The scope table in `logto-setup.md` must stay equal to the scopes actually
  enforced by `requireScopes(...)` across the route files.
