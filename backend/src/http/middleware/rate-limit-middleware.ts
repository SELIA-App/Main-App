import { getConnInfo } from "hono/bun";
import { createMiddleware } from "hono/factory";
import type { LoggerService, RateLimitService } from "../../core";
import type { AppEnv } from "../types";

interface Dependencies {
  loggerService: LoggerService;
  rateLimitService: RateLimitService;
}

const RATE_LIMIT_MAX_REQUESTS = 60;
const RATE_LIMIT_WINDOW_MS = 60_000;

function getClientAddress(c: Parameters<typeof getConnInfo>[0]): string {
  const connInfo = getConnInfo(c);
  return connInfo.remote.address || "unknown";
}

export function createRateLimitMiddleware(dependencies: Dependencies) {
  const { loggerService, rateLimitService } = dependencies;

  return createMiddleware<AppEnv>(async (c, next) => {
    const clientAddress = getClientAddress(c);
    const result = await rateLimitService.consume({
      key: clientAddress,
      limit: RATE_LIMIT_MAX_REQUESTS,
      windowMs: RATE_LIMIT_WINDOW_MS,
    });

    c.header("x-ratelimit-limit", String(result.limit));
    c.header("x-ratelimit-remaining", String(result.remaining));
    c.header("x-ratelimit-reset", String(result.resetAt));

    if (!result.allowed) {
      c.header("retry-after", String(result.retryAfterSeconds));

      loggerService.warn({
        message: "HTTP request rate limited",
        ip: clientAddress,
        method: c.req.method,
        path: c.req.path,
      });

      return c.json(
        {
          message: "Твърде много заявки. Опитайте отново след малко",
        },
        429,
      );
    }

    return await next();
  });
}
