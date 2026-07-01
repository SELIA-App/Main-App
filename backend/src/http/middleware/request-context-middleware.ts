import { createMiddleware } from "hono/factory";
import type { AppEnv, RequestContext } from "../types";

export const requestContextMiddleware = createMiddleware<AppEnv>(
  async (c, next) => {
    const requestContext: RequestContext = {
      requestId: crypto.randomUUID(),
      startedAt: Date.now(),
    };

    c.set("requestContext", requestContext);

    await next();

    c.header("x-request-id", requestContext.requestId);
  },
);
