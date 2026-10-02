import { describe, expect, test } from "bun:test";
import { Hono } from "hono";
import type { LoggerService, Principal, TokenVerifier } from "../../src/core";
import {
  createAuthentication,
  createAuthGate,
  requireScopes,
  requireUser,
} from "../../src/http/middleware/auth-middleware";
import type { AppEnv } from "../../src/http/types";

const noopLogger: LoggerService = {
  debug: () => {},
  info: () => {},
  warn: () => {},
  error: () => {},
};

/** Maps a bearer token to a principal; the token "bad" fails verification. */
const fakeVerifier: TokenVerifier = {
  async verify(token: string): Promise<Principal> {
    if (token === "user") {
      return { type: "user", subject: "u1", scopes: [] };
    }
    if (token === "reader") {
      return { type: "user", subject: "u2", scopes: ["read:registrations"] };
    }
    if (token === "event-admin") {
      return { type: "user", subject: "u3", scopes: ["manage:events"] };
    }
    if (token === "event-deleter") {
      return { type: "user", subject: "u4", scopes: ["delete:events"] };
    }
    if (token === "service") {
      return {
        type: "service",
        subject: "svc",
        scopes: ["read:registrations"],
        clientId: "svc",
      };
    }
    throw new Error("invalid token");
  },
};

function buildApp() {
  const app = new Hono<AppEnv>();
  app.use(
    "*",
    createAuthentication({
      tokenVerifier: fakeVerifier,
      loggerService: noopLogger,
    }),
  );
  app.use("*", createAuthGate());

  app.get("/health", (c) => c.text("ok")); // public (allowlist)
  app.get("/events/:idOrSlug/statistics", (c) => c.text("ok")); // public (allowlist)
  app.get("/events", (c) => c.text("ok")); // protected by the gate only
  app.get("/events/:id", (c) => c.text("ok")); // protected by the gate only
  app.get("/me", (c) => c.text("ok")); // protected by the gate only
  app.get("/registrations/:id", requireScopes("read:registrations"), (c) =>
    c.text("ok"),
  );
  app.post("/events/:eventId/registrations", requireUser(), (c) =>
    c.text("ok"),
  );
  app.delete("/events/:id", requireScopes("delete:events"), (c) =>
    c.body(null, 204),
  );
  return app;
}

const bearer = (token: string) => ({
  headers: { authorization: `Bearer ${token}` },
});

describe("auth gate (default-deny)", () => {
  const app = buildApp();

  test("allows public routes without a token", async () => {
    expect((await app.request("/health")).status).toBe(200);
    expect((await app.request("/events/e1/statistics")).status).toBe(200);
  });

  test("denies a non-public route without a token (401)", async () => {
    expect((await app.request("/events")).status).toBe(401);
    expect((await app.request("/events/e1")).status).toBe(401);
    expect((await app.request("/me")).status).toBe(401);
    expect((await app.request("/registrations/r1")).status).toBe(401);
  });

  test("an invalid token is treated as anonymous → 401 on protected", async () => {
    expect((await app.request("/me", bearer("bad"))).status).toBe(401);
    expect((await app.request("/events", bearer("bad"))).status).toBe(401);
  });

  test("a valid token satisfies the gate on an unguarded protected route", async () => {
    expect((await app.request("/me", bearer("user"))).status).toBe(200);
    expect((await app.request("/events", bearer("user"))).status).toBe(200);
    expect((await app.request("/events/e1", bearer("user"))).status).toBe(200);
  });
});

describe("auth gate under the /api mount (production shape)", () => {
  // Routes run in a sub-app mounted at /api, exactly like create-app.ts.
  const api = new Hono<AppEnv>();
  api.use(
    "*",
    createAuthentication({
      tokenVerifier: fakeVerifier,
      loggerService: noopLogger,
    }),
  );
  api.use("*", createAuthGate());
  api.get("/health", (c) => c.text("ok"));
  api.get("/me", (c) => c.text("ok"));
  const root = new Hono().route("/api", api);

  test("public route is reachable through the prefix", async () => {
    expect((await root.request("/api/health")).status).toBe(200);
  });

  test("protected route is still denied through the prefix", async () => {
    expect((await root.request("/api/me")).status).toBe(401);
    expect((await root.request("/api/me", bearer("user"))).status).toBe(200);
  });
});

describe("requireScopes", () => {
  const app = buildApp();

  test("403 when the principal lacks the scope", async () => {
    expect(
      (await app.request("/registrations/r1", bearer("user"))).status,
    ).toBe(403);
  });

  test("200 when the principal has the scope", async () => {
    expect(
      (await app.request("/registrations/r1", bearer("reader"))).status,
    ).toBe(200);
  });

  test("separates permanent event deletion from normal event administration", async () => {
    expect(
      (
        await app.request("/events/e1", {
          method: "DELETE",
          ...bearer("event-admin"),
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await app.request("/events/e1", {
          method: "DELETE",
          ...bearer("event-deleter"),
        })
      ).status,
    ).toBe(204);
  });
});

describe("requireUser", () => {
  const app = buildApp();

  test("403 for a service (M2M) principal", async () => {
    const res = await app.request("/events/e1/registrations", {
      method: "POST",
      ...bearer("service"),
    });
    expect(res.status).toBe(403);
  });

  test("200 for a user principal", async () => {
    const res = await app.request("/events/e1/registrations", {
      method: "POST",
      ...bearer("user"),
    });
    expect(res.status).toBe(200);
  });
});
