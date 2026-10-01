import type { MiddlewareHandler } from "hono";
import type { AppEnv } from "../types";

/**
 * Clickjacking protection middleware: prevents embedding any response
 * in iframes via X-Frame-Options: DENY and CSP frame-ancestors 'none'.
 */
export const securityHeadersMiddleware: MiddlewareHandler<AppEnv> = async (
  c,
  next,
) => {
  await next();
  c.res.headers.set("X-Frame-Options", "DENY");
  c.res.headers.set("Content-Security-Policy", "frame-ancestors 'none'");
};
