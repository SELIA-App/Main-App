# syntax=docker/dockerfile:1

# ---- Stage 1: build the frontend to static assets ----
FROM oven/bun:1.3.11 AS frontend
WORKDIR /app/frontend

# Vite inlines these at build time (public SPA config).
ARG VITE_LOGTO_ENDPOINT=http://localhost:3001
ARG VITE_LOGTO_APP_ID=replace-with-spa-app-id
ARG VITE_LOGTO_API_RESOURCE=https://api.selia.local/registration
# Optional per-deployment content: organiser contacts and registration help
# videos (formats in frontend/.env.example). Unset = the blocks are hidden.
ARG VITE_CONTACT_PHONE=
ARG VITE_CONTACT_EMAIL=
ARG VITE_HELP_VIDEOS=
# PostHog (session replay + error tracking). Off unless a key is passed and
# SELIA_POSTHOG_DISABLE != "true" — set per deployment environment.
ARG SELIA_POSTHOG_DISABLE=true
ARG SELIA_POSTHOG_API_KEY=
ARG SELIA_POSTHOG_API_HOST=
ENV VITE_LOGTO_ENDPOINT=$VITE_LOGTO_ENDPOINT \
    VITE_LOGTO_APP_ID=$VITE_LOGTO_APP_ID \
    VITE_LOGTO_API_RESOURCE=$VITE_LOGTO_API_RESOURCE \
    VITE_CONTACT_PHONE=$VITE_CONTACT_PHONE \
    VITE_CONTACT_EMAIL=$VITE_CONTACT_EMAIL \
    VITE_HELP_VIDEOS=$VITE_HELP_VIDEOS \
    SELIA_POSTHOG_DISABLE=$SELIA_POSTHOG_DISABLE \
    SELIA_POSTHOG_API_KEY=$SELIA_POSTHOG_API_KEY \
    SELIA_POSTHOG_API_HOST=$SELIA_POSTHOG_API_HOST

COPY frontend/package.json frontend/bun.lock ./
RUN bun install --frozen-lockfile
COPY frontend/ ./
RUN bun run build

# ---- Stage 2: backend runtime that serves the API + the built SPA ----
FROM oven/bun:1.3.11 AS runtime
WORKDIR /app

COPY backend/package.json backend/bun.lock ./
RUN bun install --frozen-lockfile --production
COPY backend/ ./
# Co-ship the SPA: Hono serves ./public with fallback to index.html.
COPY --from=frontend /app/frontend/dist ./public

ENV NODE_ENV=production \
    PORT=3000 \
    SERVE_STATIC=true \
    STATIC_DIR=./public \
    MIGRATE_ON_STARTUP=true

EXPOSE 3000
CMD ["bun", "run", "start"]
