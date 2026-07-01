import { Hono } from "hono";
import type { ServerDependencies } from "../bootstrap/create-server-dependencies";
import { createLoggerMiddleware } from "./middleware/logger-middleware";
import { createRateLimitMiddleware } from "./middleware/rate-limit-middleware";
import { requestContextMiddleware } from "./middleware/request-context-middleware";
import { registerEventRoutes } from "./routes/event-routes";
import { registerHealthRoutes } from "./routes/health-routes";
import { registerMeRoutes } from "./routes/me-routes";
import { registerRegistrationRoutes } from "./routes/registration-routes";
import type { AppEnv } from "./types";

export function createApp(dependencies: ServerDependencies): Hono<AppEnv> {
  const app = new Hono<AppEnv>();

  app.use("*", requestContextMiddleware);
  app.use(
    "*",
    createRateLimitMiddleware({
      loggerService: dependencies.loggerService,
      rateLimitService: dependencies.rateLimitService,
    }),
  );
  app.use(
    "*",
    createLoggerMiddleware({
      loggerService: dependencies.loggerService,
    }),
  );

  registerHealthRoutes(app);
  registerMeRoutes(app, dependencies);
  registerEventRoutes(app, dependencies);
  registerRegistrationRoutes(app, dependencies);

  return app;
}
