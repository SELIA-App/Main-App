# SELIA

SELIA is a web application for running events: participant registration, accommodation, logistics and transport, the event schedule, scoring, protocols and awards. Participants use a **portal**; staff work in a **backoffice** made of role-based modules. It is organisation-agnostic: anything specific to one organiser comes from configuration and data, not from the code.

The user interface is in **Bulgarian**. Code, documentation and commit messages are in English.

## Modules

- **Registration** — events, categories and subcategories, registration forms, participants and guardians, substitutions, cancellations.
- **Accommodation** — hotels, rooms, travel groups, placement, reception and arrivals.
- **Logistics** — coaches, transport options, boarding, coach escorts.
- **Schedule** — the programme of an event, shown to staff and in the portal.
- **Scoring** — jury assignments, scoring boards, work turn-in, rankings, certificates.
- **Exports** — participant exports, protocols from Excel templates, awards.
- **System** — users and roles, schools and hotels catalogs, audit history, work declarations, event types.

Detailed behaviour is described in [`backend/docs/architecture.md`](backend/docs/architecture.md) and the shared vocabulary in [`GLOSSARY.md`](GLOSSARY.md).

## Tech stack

- **Backend:** Bun, Hono (Zod-validated, self-documenting OpenAPI routes), Drizzle ORM, PostgreSQL.
- **Frontend:** React, Vite, TypeScript, Tailwind CSS, TanStack Query and Router, a typed Hono RPC client.
- **Identity:** [Logto](https://logto.io) (OIDC, roles and permissions); the backend validates JWTs and reads profiles from Logto on demand.
- **Delivery:** one Docker image serves the API under `/api` and the built SPA.

## Repository layout

```
backend/        Bun/Hono API, Drizzle schema and migrations, backend docs and scripts
frontend/       React SPA (portal + backoffice) and the staff guide articles (content/)
docs/           Architecture decision records (adr/), task notes and design notes
dev-resources/  Helper scripts, e.g. for building the school catalog
docker/         Postgres init scripts used by docker-compose.yml
scripts/        Maintenance scripts (e.g. copy-event.mjs)
Dockerfile      Production image (SPA + API)
docker-compose.yml  Local dependencies: Postgres, Logto, Adminer; optional `app` profile
```

## Quick start

You need [Bun](https://bun.sh) 1.3+ and Docker with Compose. The full walkthrough, including the one-time Logto configuration, is in [`backend/docs/running-locally.md`](backend/docs/running-locally.md).

```bash
docker compose up -d                # Postgres + Logto + Adminer
cd backend
cp .env.example .env                # fill the Logto M2M credentials
bun install
bun run db:migrate                  # schema and reference seeds
bun run dev                         # API on http://localhost:3000

cd ../frontend
cp .env.example .env                # fill VITE_LOGTO_APP_ID
bun install
bun run dev                         # http://portal.localhost:5180 and http://backoffice.localhost:5180
```

To run the production-like single image instead: `docker compose --profile app up -d --build` (see the same walkthrough).

Useful checks: `bun run build` (typecheck), `bun test` (backend), `bun run test` (frontend), `bun run lint`. After changing a backend route or schema, run `bun run gen:api-types` in `backend/`.

## Configuration

- `.env.example` (root): environment of the single-container deployment (build-time `VITE_*` values and runtime backend values).
- [`backend/.env.example`](backend/.env.example) and [`frontend/.env.example`](frontend/.env.example): variables for running each package directly on the host.
- Logto API resource, permissions and roles: [`backend/docs/logto-setup.md`](backend/docs/logto-setup.md); which role opens which screen: [`backend/docs/roles-and-screens.md`](backend/docs/roles-and-screens.md).

## Documentation

- [`docs/adr/`](docs/adr) — architecture decision records.
- [`backend/docs/architecture.md`](backend/docs/architecture.md) — structure, modules, endpoints, data model.
- [`backend/docs/running-locally.md`](backend/docs/running-locally.md), [`backend/README.md`](backend/README.md), [`frontend/README.md`](frontend/README.md) — running, scripts, configuration.
- [`backend/docs/logto-setup.md`](backend/docs/logto-setup.md), [`backend/docs/permissions-plan.md`](backend/docs/permissions-plan.md) — authentication and permissions.
- [`GLOSSARY.md`](GLOSSARY.md) — domain terms; [`CLAUDE.md`](CLAUDE.md) — rules for contributors and coding agents.
- The OpenAPI reference is served by the running backend at `/api/docs`.

## Contributors

See [`CONTRIBUTORS.md`](CONTRIBUTORS.md).

## License

[MIT](LICENSE)
