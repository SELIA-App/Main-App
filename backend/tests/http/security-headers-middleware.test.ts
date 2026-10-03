import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { Scalar } from "@scalar/hono-api-reference";
import { Hono } from "hono";
import { serveStatic } from "hono/bun";
import { cors } from "hono/cors";
import { securityHeadersMiddleware } from "../../src/http/middleware/security-headers-middleware";
import type { AppEnv } from "../../src/http/types";

describe("securityHeadersMiddleware", () => {
  const originalNodeEnv = process.env.NODE_ENV;

  beforeEach(() => {
    process.env.NODE_ENV = "test";
  });

  afterEach(() => {
    if (originalNodeEnv === undefined) {
      delete process.env.NODE_ENV;
    } else {
      process.env.NODE_ENV = originalNodeEnv;
    }
  });

  function assertBaselineHeaders(res: Response) {
    expect(res.headers.get("X-Frame-Options")).toBe("DENY");
    expect(res.headers.get("Content-Security-Policy")).toBe(
      "frame-ancestors 'none'",
    );
    expect(res.headers.get("X-Content-Type-Options")).toBe("nosniff");
  }

  test("sets baseline security headers on standard 200 responses", async () => {
    const app = new Hono<AppEnv>()
      .use("*", securityHeadersMiddleware)
      .get("/test", (c) => c.text("ok"));

    const res = await app.request("/test");
    expect(res.status).toBe(200);
    assertBaselineHeaders(res);
  });

  test("sets baseline security headers on 404 Not Found responses", async () => {
    const app = new Hono<AppEnv>()
      .use("*", securityHeadersMiddleware)
      .get("/test", (c) => c.text("ok"));

    const res = await app.request("/non-existent-route");
    expect(res.status).toBe(404);
    assertBaselineHeaders(res);
  });

  test("sets baseline security headers on 500 Internal Server Error responses", async () => {
    const app = new Hono<AppEnv>()
      .use("*", securityHeadersMiddleware)
      .get("/failing", () => {
        throw new Error("Unexpected failure");
      });

    const res = await app.request("/failing");
    expect(res.status).toBe(500);
    assertBaselineHeaders(res);
  });

  test("sets baseline security headers on CORS preflight (OPTIONS) responses", async () => {
    const app = new Hono<AppEnv>()
      .use("*", securityHeadersMiddleware)
      .use(
        "/api/events/:id/statistics",
        cors({
          origin: "*",
          allowMethods: ["GET", "OPTIONS"],
          allowHeaders: ["Content-Type"],
        }),
      )
      .get("/api/events/:id/statistics", (c) => c.json({ count: 42 }));

    const res = await app.request("/api/events/test-slug/statistics", {
      method: "OPTIONS",
      headers: {
        Origin: "https://school.bg",
        "Access-Control-Request-Method": "GET",
      },
    });

    expect(res.status).toBe(204);
    expect(res.headers.get("Access-Control-Allow-Origin")).toBe("*");
    assertBaselineHeaders(res);
  });

  test("sets baseline security headers on Scalar API documentation route", async () => {
    const app = new Hono<AppEnv>()
      .use("*", securityHeadersMiddleware)
      .get("/docs", Scalar({ url: "/openapi.json", pageTitle: "SELIA API" }));

    const res = await app.request("/docs");
    expect(res.status).toBe(200);
    assertBaselineHeaders(res);
  });

  test("sets correct Content-Type and X-Content-Type-Options on static assets (JS and CSS)", async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "selia-static-test-"));
    try {
      fs.writeFileSync(path.join(tmpDir, "bundle.js"), "console.log('selia');");
      fs.writeFileSync(path.join(tmpDir, "styles.css"), "body { margin: 0; }");

      const app = new Hono<AppEnv>()
        .use("*", securityHeadersMiddleware)
        .use(
          "/static/*",
          serveStatic({
            root: tmpDir,
            rewriteRequestPath: (p) => p.replace(/^\/static/, ""),
          }),
        );

      const resJs = await app.request("/static/bundle.js");
      expect(resJs.status).toBe(200);
      expect(resJs.headers.get("Content-Type")).toContain("text/javascript");
      expect(resJs.headers.get("X-Content-Type-Options")).toBe("nosniff");
      expect(resJs.headers.get("X-Frame-Options")).toBe("DENY");

      const resCss = await app.request("/static/styles.css");
      expect(resCss.status).toBe(200);
      expect(resCss.headers.get("Content-Type")).toContain("text/css");
      expect(resCss.headers.get("X-Content-Type-Options")).toBe("nosniff");
      expect(resCss.headers.get("X-Frame-Options")).toBe("DENY");
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  test("omits Strict-Transport-Security in non-production environments", async () => {
    process.env.NODE_ENV = "test";
    const app = new Hono<AppEnv>()
      .use("*", securityHeadersMiddleware)
      .get("/test", (c) => c.text("ok"));

    const res = await app.request("/test");
    expect(res.headers.get("Strict-Transport-Security")).toBeNull();
  });

  test("sets Strict-Transport-Security in production environment", async () => {
    process.env.NODE_ENV = "production";
    const app = new Hono<AppEnv>()
      .use("*", securityHeadersMiddleware)
      .get("/test", (c) => c.text("ok"));

    const res = await app.request("/test");
    expect(res.headers.get("Strict-Transport-Security")).toBe(
      "max-age=31536000",
    );
    assertBaselineHeaders(res);
  });

  test("sets Strict-Transport-Security on error responses in production environment", async () => {
    process.env.NODE_ENV = "production";
    const app = new Hono<AppEnv>()
      .use("*", securityHeadersMiddleware)
      .get("/failing", () => {
        throw new Error("Production failure");
      });

    const res = await app.request("/failing");
    expect(res.status).toBe(500);
    expect(res.headers.get("Strict-Transport-Security")).toBe(
      "max-age=31536000",
    );
    assertBaselineHeaders(res);
  });
});
