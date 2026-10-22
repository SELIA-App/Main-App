import { describe, expect, test } from "bun:test";
import { Hono } from "hono";
import type {
  LoggerService,
  Permission,
  Principal,
  TokenVerifier,
} from "../../src/core";
import {
  createAuthentication,
  createAuthGate,
  requireAnyScope,
  requireScopes,
} from "../../src/http/middleware/auth-middleware";
import type { AppEnv } from "../../src/http/types";

/**
 * `requireAnyScope` is one-of, where `requireScopes` is all-of. It exists for the
 * accommodation participant projection, which the admin, hotel, bus and
 * admissioner views all read with different columns.
 */

const noopLogger: LoggerService = {
  debug: () => {},
  info: () => {},
  warn: () => {},
  error: () => {},
};

/** Each token maps to a principal holding exactly the named scopes. */
const scopesByToken: Record<string, string[]> = {
  admin: ["accommodation:admin"],
  hotel: ["accommodation:rooms"],
  bus: ["logistics:boarding"],
  desk: ["accommodation:arrivals"],
  reader: ["service:read-accommodation"],
  judge: ["scoring:jury"],
  both: ["logistics:boarding", "accommodation:arrivals"],
};

const fakeVerifier: TokenVerifier = {
  async verify(token: string): Promise<Principal> {
    const scopes = scopesByToken[token];
    if (!scopes) throw new Error("invalid token");
    return { type: "user", subject: token, scopes };
  },
};

const OPERATIONAL: Permission[] = [
  "accommodation:admin",
  "accommodation:rooms",
  "logistics:boarding",
  "accommodation:arrivals",
  "service:read-accommodation",
];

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

  app.get("/shared", requireAnyScope(...OPERATIONAL), (c) => c.text("ok"));
  app.post("/boarding", requireScopes("logistics:boarding"), (c) => c.text("ok"));
  app.post("/arrival", requireScopes("accommodation:arrivals"), (c) => c.text("ok"));
  app.post(
    "/rooms",
    requireScopes("accommodation:rooms"),
    (c) => c.text("ok"),
  );
  // All-of, to contrast with the one-of behaviour above.
  app.get(
    "/both-required",
    requireScopes("logistics:boarding", "accommodation:arrivals"),
    (c) => c.text("ok"),
  );
  return app;
}

const bearer = (token: string) => ({
  headers: { authorization: `Bearer ${token}` },
});

describe("requireAnyScope", () => {
  const app = buildApp();

  test("every operational role can read the shared projection", async () => {
    for (const token of ["admin", "hotel", "bus", "desk", "reader"]) {
      expect((await app.request("/shared", bearer(token))).status).toBe(200);
    }
  });

  test("403 for an authenticated principal with none of the scopes", async () => {
    expect((await app.request("/shared", bearer("judge"))).status).toBe(403);
  });

  test("401 without a token", async () => {
    expect((await app.request("/shared")).status).toBe(401);
  });
});

describe("write scopes stay separated per role", () => {
  const app = buildApp();
  const post = (path: string, token: string) =>
    app.request(path, { method: "POST", ...bearer(token) });

  test("the coach conductor cannot mark arrivals or edit rooms", async () => {
    expect((await post("/boarding", "bus")).status).toBe(200);
    expect((await post("/arrival", "bus")).status).toBe(403);
    expect((await post("/rooms", "bus")).status).toBe(403);
  });

  test("the admissioner cannot mark boarding or edit rooms", async () => {
    expect((await post("/arrival", "desk")).status).toBe(200);
    expect((await post("/boarding", "desk")).status).toBe(403);
    expect((await post("/rooms", "desk")).status).toBe(403);
  });

  test("the hotel desk cannot mark boarding or arrivals", async () => {
    expect((await post("/rooms", "hotel")).status).toBe(200);
    expect((await post("/boarding", "hotel")).status).toBe(403);
    expect((await post("/arrival", "hotel")).status).toBe(403);
  });

  test("a read-only consumer cannot write anything", async () => {
    expect((await post("/boarding", "reader")).status).toBe(403);
    expect((await post("/arrival", "reader")).status).toBe(403);
    expect((await post("/rooms", "reader")).status).toBe(403);
  });
});

describe("requireScopes remains all-of", () => {
  const app = buildApp();

  test("one of two required scopes is not enough", async () => {
    expect((await app.request("/both-required", bearer("bus"))).status).toBe(403);
  });

  test("holding both passes", async () => {
    expect((await app.request("/both-required", bearer("both"))).status).toBe(200);
  });
});
