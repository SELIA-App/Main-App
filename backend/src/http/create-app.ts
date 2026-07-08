import { Scalar } from "@scalar/hono-api-reference";
import { Hono } from "hono";
import { serveStatic } from "hono/bun";
import { openAPIRouteHandler } from "hono-openapi";
import type { ServerDependencies } from "../bootstrap/create-server-dependencies";
import { env } from "../config/env";
import { version } from "../version";
import { createLoggerMiddleware } from "./middleware/logger-middleware";
import { Tags } from "./openapi/helpers";
import { createRateLimitMiddleware } from "./middleware/rate-limit-middleware";
import { requestContextMiddleware } from "./middleware/request-context-middleware";
import { registerCategoryRoutes } from "./routes/category-routes";
import { registerEventRoutes } from "./routes/event-routes";
import { registerEventTypeRoutes } from "./routes/event-type-routes";
import { registerHealthRoutes } from "./routes/health-routes";
import { registerMeRoutes } from "./routes/me-routes";
import { registerRegistrationRoutes } from "./routes/registration-routes";
import { registerSchoolRoutes } from "./routes/school-routes";
import { registerScoringRoutes } from "./routes/scoring-routes";
import { registerScoringConfigRoutes } from "./routes/scoring-config-routes";
import { registerScoringResultsRoutes } from "./routes/scoring-results-routes";
import { registerScoringIngestRoutes } from "./routes/scoring-ingest-routes";
import type { AppEnv } from "./types";

/** The REST API, mounted under /api. */
function createApiApp(dependencies: ServerDependencies): Hono<AppEnv> {
  const api = new Hono<AppEnv>();

  api.use("*", requestContextMiddleware);
  api.use(
    "*",
    createRateLimitMiddleware({
      loggerService: dependencies.loggerService,
      rateLimitService: dependencies.rateLimitService,
    }),
  );
  api.use(
    "*",
    createLoggerMiddleware({ loggerService: dependencies.loggerService }),
  );

  registerHealthRoutes(api);
  registerMeRoutes(api, dependencies);
  registerEventTypeRoutes(api, dependencies);
  registerEventRoutes(api, dependencies);
  registerCategoryRoutes(api, dependencies);
  registerRegistrationRoutes(api, dependencies);
  registerSchoolRoutes(api, dependencies);
  registerScoringRoutes(api, dependencies);
  registerScoringConfigRoutes(api, dependencies);
  registerScoringResultsRoutes(api, dependencies);
  registerScoringIngestRoutes(api, dependencies);

  // OpenAPI: the document is generated from the routes registered above (their
  // `describeRoute(...)` annotations + the Zod schemas), so it can't drift from
  // the code. `servers: /api` means the documented paths are relative to this
  // sub-app (e.g. `/events`), matching how they are mounted.
  api.get(
    "/openapi.json",
    openAPIRouteHandler(api, {
      exclude: ["/openapi.json", "/docs"],
      documentation: {
        openapi: "3.1.0",
        info: {
          title: "SELIA registration service API",
          version: "1.0.0",
          description:
            "REST API for the SELIA registration & scoring service. " +
            `Build: ${version.commit} (${version.source}).\n\n` +
            "Auth is a Logto bearer access token (`Authorization: Bearer <jwt>`). " +
            "Protected operations note the scope they require; self-service " +
            "operations only require an authenticated user.",
        },
        servers: [{ url: "/api", description: "This service" }],
        components: {
          securitySchemes: {
            bearerAuth: {
              type: "http",
              scheme: "bearer",
              bearerFormat: "JWT",
              description: "Logto access token (JWT).",
            },
          },
        },
        tags: Object.values(Tags).map((name) => ({ name })),
      },
    }),
  );

  api.get(
    "/docs",
    Scalar({ url: "/api/openapi.json", pageTitle: "SELIA API" }),
  );

  return api;
}

export function createApp(dependencies: ServerDependencies): Hono<AppEnv> {
  const app = new Hono<AppEnv>();

  app.route("/api", createApiApp(dependencies));

  // Co-shipped SPA (production image): serve built static assets, falling back
  // to index.html for client-side routes. Dev serves the SPA via Vite instead.
  if (env.SERVE_STATIC) {
    const root = env.STATIC_DIR;
    app.use("/*", serveStatic({ root }));
    app.get("/*", serveStatic({ path: "index.html", root }));
  }

  return app;
}
