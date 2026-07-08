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
code. When you add or change a route, keep all of this in one change:

1. **Validate request bodies with `
`, not manual `safeParse`.** Use
   the helper from `backend/src/http/openapi/helpers.ts`:

   ```ts
   app.post(
     "/things",
     describeRoute({ /* see step 2 */ }),
     authenticate,
     requireScopes("manage:events"),        // or requireUser(), or nothing (public)
     validateJson(createThingBodySchema, "Invalid thing"),  // 400 → { message, issues }
     async (c) => {
       const body = c.req.valid("json");     // typed, already-validated
       // ...
     },
   );
   ```

   `validateJson` is `hono-openapi`'s OpenAPI-aware validator: it enforces the
   schema at runtime **and** auto-populates the operation's `requestBody` in the
   spec. Do **not** also add `requestBody` to `describeRoute` — the validator
   supplies it. Keep the standard 400 shape `{ message, issues }` (that's what
   the helper returns; pass a per-route message). Read validated data with
   `c.req.valid("json")` — never re-parse.

2. **Annotate every route with `describeRoute(...)`** (from `hono-openapi`) so it
   appears in the spec: a `tags` entry (use the `Tags` constants), a `summary`,
   `parameters` for path/query (use `pathParam`/`queryParam`), `security: bearer`
   for authenticated routes, and a `responses` map built with `jsonResponse` /
   `envelope` / `errors[...]` / `noContent`. Response bodies reference the Zod
   entity schemas from `core`; shapes with no `core` counterpart get a doc-only
   schema in `backend/src/http/openapi/schemas.ts` (comment it with the TS type
   it mirrors).

3. **Reuse `core` Zod schemas** for request/response shapes — don't hand-write
   OpenAPI schema objects. This is what keeps the spec truthful.

4. **Update the endpoint docs** per the table above (`architecture.md`,
   `logto-setup.md` — especially the access-tier list and scope table if the auth
   tier changed).

The helpers live in `backend/src/http/openapi/`. There should be **no**
`schema.safeParse(await c.req.json())` in a route handler — that's the old
pattern; use `validateJson` instead.
