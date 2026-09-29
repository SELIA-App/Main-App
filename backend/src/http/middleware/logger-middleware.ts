import { createMiddleware } from "hono/factory";
import type { LoggerService } from "../../core";
import type { AppEnv } from "../types";

interface Dependencies {
  loggerService: LoggerService;
}

export function createLoggerMiddleware(dependencies: Dependencies) {
  const { loggerService } = dependencies;

  return createMiddleware<AppEnv>(async (c, next) => {
    const requestContext = c.get("requestContext");
    const startedAt = requestContext.startedAt;

    await next();

    loggerService.debug({
      message: "HTTP request completed",
      requestId: requestContext.requestId,
      method: c.req.method,
      path: c.req.path,
      status: c.res.status,
      durationMs: Date.now() - startedAt,
    });
  });
}
