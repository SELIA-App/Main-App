import type { MiddlewareHandler } from "hono";
import type { AppEnv } from "../types";

/**
 * Safely parse the optional custom PostHog host origin.
 * Never throws, ensuring malformed environment variables cannot cause request failures.
 */
function getCustomPosthogOrigin(): string {
  const host = process.env.SELIA_POSTHOG_API_HOST?.trim();
  if (!host) return "";
  try {
    const url =
      host.startsWith("http://") || host.startsWith("https://")
        ? new URL(host)
        : new URL(`https://${host}`);
    return url.origin;
  } catch {
    return "";
  }
}

/**
 * Baseline security headers middleware:
 * - Clickjacking defense: X-Frame-Options: DENY and CSP frame-ancestors 'none'
 * - MIME-sniffing defense: X-Content-Type-Options: nosniff
 * - Referrer privacy: Referrer-Policy: strict-origin-when-cross-origin
 * - Transport security: Strict-Transport-Security in production only (scoped, no includeSubDomains)
 * - XSS defense: Strict script restrictions, Web Worker blob support for PostHog Session Replay,
 *   and plugin disabling (object-src 'none', base-uri 'self') with scoped jsDelivr/inline script
 *   permission exclusively for the Scalar documentation route.
 */
export const securityHeadersMiddleware: MiddlewareHandler<AppEnv> = async (
  c,
  next,
) => {
  await next();
  c.res.headers.set("X-Frame-Options", "DENY");
  c.res.headers.set("X-Content-Type-Options", "nosniff");
  c.res.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");

  if (process.env.NODE_ENV === "production") {
    c.res.headers.set("Strict-Transport-Security", "max-age=31536000");
  }

  const isDocsRoute =
    c.req.path === "/docs" ||
    c.req.path === "/docs/" ||
    c.req.path === "/api/docs" ||
    c.req.path === "/api/docs/";

  if (isDocsRoute) {
    c.res.headers.set(
      "Content-Security-Policy",
      "frame-ancestors 'none'; object-src 'none'; base-uri 'self'; script-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net",
    );
  } else {
    const customHost = getCustomPosthogOrigin();
    const allowedScripts = [
      "'self'",
      "https://*.posthog.com",
      "https://us-assets.i.posthog.com",
      "https://eu-assets.i.posthog.com",
      customHost,
    ]
      .filter(Boolean)
      .join(" ");

    c.res.headers.set(
      "Content-Security-Policy",
      `frame-ancestors 'none'; object-src 'none'; base-uri 'self'; script-src ${allowedScripts}; worker-src 'self' blob:`,
    );
  }
};
