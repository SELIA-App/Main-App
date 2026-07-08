import { Scalar } from "@scalar/hono-api-reference";
import { Hono } from "hono";
import { serveStatic } from "hono/bun";
import { HTTPException } from "hono/http-exception";
import { openAPIRouteHandler } from "hono-openapi";
import type { ServerDependencies } from "../bootstrap/create-server-dependencies";
import { env } from "../config/env";
import { isDomainError } from "../core";
import { version } from "../version";
import {
  createAuthentication,
  createAuthGate,
} from "./middleware/auth-middleware";
import { createLoggerMiddleware } from "./middleware/logger-middleware";
import { Tags } from "./openapi/helpers";
import { createProvisioningMiddleware } from "./middleware/provisioning-middleware";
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

  // Authentication is global and default-deny: the token is verified once, then
  // the gate rejects any non-public route without a principal. Individual routes
  // add scope/role checks on top (requireScopes / requireUser). Lazy
  // provisioning then runs for authenticated users (idempotent, non-blocking).
  api.use(
    "*",
    createAuthentication({
      tokenVerifier: dependencies.tokenVerifier,
      loggerService: dependencies.loggerService,
    }),
  );
  api.use("*", createAuthGate());
  api.use(
    "*",
    createProvisioningMiddleware({
      participantRepository: dependencies.participantRepository,
      loggerService: dependencies.loggerService,
    }),
  );

  // Single place unexpected/domain errors are turned into responses + logged.
  api.onError((error, c) => {
    const ctx = c.get("requestContext");
    const meta = {
      requestId: ctx?.requestId,
      method: c.req.method,
      path: c.req.path,
      durationMs: ctx ? Date.now() - ctx.startedAt : undefined,
    };

    if (isDomainError(error)) {
      dependencies.loggerService.debug({
        message: "Request rejected",
        ...meta,
        status: error.status,
        error: error.message,
      });
      const body =
        error.issues !== undefined
          ? { message: error.message, issues: error.issues }
          : { message: error.message };
      return c.json(body, error.status);
    }

    // Hono's own HTTP exceptions (e.g. body-parse failures) carry their status.
    if (error instanceof HTTPException) {
      return error.getResponse();
    }

    dependencies.loggerService.error({
      message: "Unhandled error",
      ...meta,
      status: 500,
      error: error instanceof Error ? error.message : String(error),
      stack: error instanceof Error ? error.stack : undefined,
    });
    return c.json({ message: "Internal Server Error" }, 500);
  });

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
