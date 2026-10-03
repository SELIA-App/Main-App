import { describe, expect, test } from "bun:test";
import { Hono } from "hono";
import { securityHeadersMiddleware } from "../../src/http/middleware/security-headers-middleware";
import type { AppEnv } from "../../src/http/types";

describe("securityHeadersMiddleware", () => {
  test("sets X-Frame-Options to DENY and frame-ancestors to 'none'", async () => {
    const app = new Hono<AppEnv>()
      .use("*", securityHeadersMiddleware)
      .get("/test", (c) => c.text("ok"));

    const res = await app.request("/test");
    expect(res.status).toBe(200);
    expect(res.headers.get("X-Frame-Options")).toBe("DENY");
    expect(res.headers.get("Content-Security-Policy")).toBe(
      "frame-ancestors 'none'",
    );
  });
});
