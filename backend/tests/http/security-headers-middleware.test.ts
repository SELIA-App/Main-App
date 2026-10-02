import { afterEach, describe, expect, test } from "bun:test";
import { Hono } from "hono";
import { securityHeadersMiddleware } from "../../src/http/middleware/security-headers-middleware";
import type { AppEnv } from "../../src/http/types";

describe("securityHeadersMiddleware", () => {
  const originalNodeEnv = process.env.NODE_ENV;
  const originalPosthogHost = process.env.SELIA_POSTHOG_API_HOST;

  afterEach(() => {
    process.env.NODE_ENV = originalNodeEnv;
    process.env.SELIA_POSTHOG_API_HOST = originalPosthogHost;
  });

  test("sets baseline security headers in non-production environment", async () => {
    process.env.NODE_ENV = "test";
    delete process.env.SELIA_POSTHOG_API_HOST;

    const app = new Hono<AppEnv>()
      .use("*", securityHeadersMiddleware)
      .get("/test", (c) => c.text("ok"));

    const res = await app.request("/test");
    expect(res.status).toBe(200);
    expect(res.headers.get("X-Frame-Options")).toBe("DENY");
    expect(res.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(res.headers.get("Referrer-Policy")).toBe(
      "strict-origin-when-cross-origin",
    );
    expect(res.headers.get("Strict-Transport-Security")).toBeNull();

    const csp = res.headers.get("Content-Security-Policy");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("base-uri 'self'");
    expect(csp).toContain(
      "script-src 'self' https://*.posthog.com https://us-assets.i.posthog.com https://eu-assets.i.posthog.com",
    );
    expect(csp).toContain("worker-src 'self' blob:");
    expect(csp).not.toContain("'unsafe-inline'");
  });

  test("sets Strict-Transport-Security header when in production", async () => {
    process.env.NODE_ENV = "production";
    const app = new Hono<AppEnv>()
      .use("*", securityHeadersMiddleware)
      .get("/test", (c) => c.text("ok"));

    const res = await app.request("/test");
    expect(res.status).toBe(200);
    expect(res.headers.get("Strict-Transport-Security")).toBe(
      "max-age=31536000",
    );
  });

  test("safely incorporates valid SELIA_POSTHOG_API_HOST without trailing slash or path", async () => {
    process.env.SELIA_POSTHOG_API_HOST = "https://analytics.example.com/subpath";
    const app = new Hono<AppEnv>()
      .use("*", securityHeadersMiddleware)
      .get("/test", (c) => c.text("ok"));

    const res = await app.request("/test");
    expect(res.status).toBe(200);
    const csp = res.headers.get("Content-Security-Policy");
    expect(csp).toContain("https://analytics.example.com");
    expect(csp).toContain("worker-src 'self' blob:");
  });

  test("handles malformed SELIA_POSTHOG_API_HOST without throwing or failing requests", async () => {
    process.env.SELIA_POSTHOG_API_HOST = ":::invalid-url:::";
    const app = new Hono<AppEnv>()
      .use("*", securityHeadersMiddleware)
      .get("/test", (c) => c.text("ok"));

    const res = await app.request("/test");
    expect(res.status).toBe(200);
    const csp = res.headers.get("Content-Security-Policy");
    expect(csp).toContain("script-src 'self'");
    expect(csp).toContain("worker-src 'self' blob:");
  });

  test("applies scoped exception only to exact docs routes", async () => {
    const app = new Hono<AppEnv>()
      .use("*", securityHeadersMiddleware)
      .get("/docs", (c) => c.text("ok"))
      .get("/api/docs", (c) => c.text("ok"))
      .get("/api/docs-extra", (c) => c.text("ok"));

    const resDocs = await app.request("/docs");
    expect(resDocs.headers.get("Content-Security-Policy")).toBe(
      "frame-ancestors 'none'; object-src 'none'; base-uri 'self'; script-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net",
    );

    const resApiDocs = await app.request("/api/docs");
    expect(resApiDocs.headers.get("Content-Security-Policy")).toBe(
      "frame-ancestors 'none'; object-src 'none'; base-uri 'self'; script-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net",
    );

    // Ensure non-exact prefix routes do NOT receive the docs exception
    const resPrefix = await app.request("/api/docs-extra");
    const prefixCsp = resPrefix.headers.get("Content-Security-Policy");
    expect(prefixCsp).not.toContain("https://cdn.jsdelivr.net");
    expect(prefixCsp).not.toContain("'unsafe-inline'");
  });
});
