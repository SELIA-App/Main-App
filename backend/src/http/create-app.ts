import { Scalar } from "@scalar/hono-api-reference";
import { Hono } from "hono";
import { serveStatic } from "hono/bun";
import { HTTPException } from "hono/http-exception";
import { openAPIRouteHandler } from "hono-openapi";
import { z } from "zod";
import type { ServerDependencies } from "../bootstrap/create-server-dependencies";
import { env } from "../config/env";
import { isDomainError } from "../core";
import { version } from "../version";
import {
  createAuthentication,
  createAuthGate,
} from "./middleware/auth-middleware";
import { createAuditMiddleware } from "./middleware/audit-middleware";
import { createLoggerMiddleware } from "./middleware/logger-middleware";
import { protocolRoutes } from "./routes/protocol-routes";
import { Tags } from "./openapi/helpers";
import { createProvisioningMiddleware } from "./middleware/provisioning-middleware";
import { createRateLimitMiddleware } from "./middleware/rate-limit-middleware";
import { requestContextMiddleware } from "./middleware/request-context-middleware";
import { securityHeadersMiddleware } from "./middleware/security-headers-middleware";
import { accommodationHotelRoutes } from "./routes/accommodation-hotel-routes";
import { accommodationOpsRoutes } from "./routes/accommodation-ops-routes";
import { accommodationRoutes } from "./routes/accommodation-routes";
import { auditRoutes } from "./routes/audit-routes";
import { logtoNotificationRoutes } from "./routes/logto-notification-routes";
import { accountRoutes } from "./routes/account-routes";
import { categoryRoutes } from "./routes/category-routes";
import { eventRoutes } from "./routes/event-routes";
import { eventTypeRoutes } from "./routes/event-type-routes";
import { healthRoutes } from "./routes/health-routes";
import { meRoutes } from "./routes/me-routes";
import { eventStatisticsRoutes } from "./routes/event-statistics-routes";
import { participationRoutes } from "./routes/participation-routes";
import { registrationRoutes } from "./routes/registration-routes";
import { schoolRoutes } from "./routes/school-routes";
import { scoringRoutes } from "./routes/scoring-routes";
import { scoringConfigRoutes } from "./routes/scoring-config-routes";
import { scoringResultsRoutes } from "./routes/scoring-results-routes";
import { scoringIngestRoutes } from "./routes/scoring-ingest-routes";
import { scheduleRoutes } from "./routes/schedule-routes";
import { teamRoutes } from "./routes/team-routes";
import { workDeclarationRoutes } from "./routes/work-declaration-routes";
import { transportOptionRoutes } from "./routes/transport-option-routes";
import type { AppEnv } from "./types";
import { invoiceRoutes } from "./routes/invoice-routes";
import { turnInRoutes } from "./routes/turn-in-routes";
import { certificateRoutes } from "./routes/certificate-routes";

// Users read API errors as-is, so Zod's built-in validation messages (the ones
// a schema doesn't override) are reported in Bulgarian like our own.
z.config(z.locales.bg());

/**
 * Builds the REST API sub-app as a single chained expression so its full route
 * schema is captured in the return type. That inferred type is exported as
 * {@link ApiType} and consumed by the frontend's Hono RPC client — chaining is
 * what lets the client stay in sync with the routes here at the type level.
 * (Global middleware is applied before the routes, exactly as at runtime.)
 */
function buildApiApp(dependencies: ServerDependencies) {
  return (
    new Hono<AppEnv>()
      .use("*", requestContextMiddleware)
      .use(
        "*",
        createRateLimitMiddleware({
          loggerService: dependencies.loggerService,
          rateLimitService: dependencies.rateLimitService,
        }),
      )
      .use(
        "*",
        createLoggerMiddleware({ loggerService: dependencies.loggerService }),
      )
      // Authentication is global and default-deny: the token is verified once,
      // then the gate rejects any non-public route without a principal.
      // Individual routes add scope/role checks on top (requireScopes /
      // requireUser). Lazy provisioning then runs for authenticated users
      // (idempotent, non-blocking).
      .use(
        "*",
        createAuthentication({
          tokenVerifier: dependencies.tokenVerifier,
          loggerService: dependencies.loggerService,
        }),
      )
      .use("*", createAuthGate())
      .use(
        "*",
        createProvisioningMiddleware({
          participantRepository: dependencies.participantRepository,
          loggerService: dependencies.loggerService,
        }),
      )
      // Audit trail: every successful authenticated write is recorded
      // (default-on, like the auth gate — see audit-middleware.ts).
      .use(
        "*",
        createAuditMiddleware({
          auditLogRepository: dependencies.auditLogRepository,
          registrationRepository: dependencies.registrationRepository,
          roomRepository: dependencies.roomRepository,
          eventHotelRepository: dependencies.eventHotelRepository,
          categoryRepository: dependencies.categoryRepository,
          loggerService: dependencies.loggerService,
        }),
      )
      // Single place unexpected/domain errors are turned into responses + logged.
      .onError((error, c) => {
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

        // Hono's own HTTP exceptions (e.g. body-parse failures) carry status.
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
        return c.json(
          { message: "Възникна неочаквана грешка. Опитайте отново" },
          500,
        );
      })
      .route("/", healthRoutes())
      .route("/", invoiceRoutes())
      .route("/", meRoutes(dependencies))
      .route("/", eventTypeRoutes(dependencies))
      .route("/", eventRoutes(dependencies))
      .route("/", eventStatisticsRoutes(dependencies))
      .route("/", transportOptionRoutes(dependencies))
      .route("/", categoryRoutes(dependencies))
      .route("/", registrationRoutes(dependencies))
      .route("/", participationRoutes(dependencies))
      .route("/", schoolRoutes(dependencies))
      .route("/", scoringRoutes(dependencies))
      .route("/", scoringConfigRoutes(dependencies))
      .route("/", scoringResultsRoutes(dependencies))
      .route("/", scoringIngestRoutes(dependencies))
      .route("/", turnInRoutes(dependencies))
      .route("/", certificateRoutes(dependencies))
      .route("/", accommodationRoutes(dependencies))
      .route("/", accommodationHotelRoutes(dependencies))
      .route("/", accommodationOpsRoutes(dependencies))
      .route("/", auditRoutes(dependencies))
      .route("/", accountRoutes(dependencies))
      .route("/", logtoNotificationRoutes(dependencies))
      .route("/", scheduleRoutes(dependencies))
      .route("/", teamRoutes(dependencies))
      .route("/", protocolRoutes(dependencies))
      .route("/", workDeclarationRoutes(dependencies))
  );
}

/**
 * The end-to-end type of the `/api` sub-app, consumed by the frontend Hono RPC
 * client (`hc<ApiType>`). Paths are relative to the `/api` mount (e.g.
 * `/events`), so the client is created with that base URL.
 */
export type ApiType = ReturnType<typeof buildApiApp>;

/** The REST API, mounted under /api. */
function createApiApp(dependencies: ServerDependencies): Hono<AppEnv> {
  const api = buildApiApp(dependencies);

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

  app.use("*", securityHeadersMiddleware);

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
