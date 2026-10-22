import { describe, expect, it } from "bun:test";
import { Hono } from "hono";
import { registrationRoutes } from "../../src/http/routes/registration-routes";
import {
  createAuthentication,
  createAuthGate,
} from "../../src/http/middleware/auth-middleware";
import type { AppEnv } from "../../src/http/types";
import { makeAccommodationDeps } from "../accommodation/fakes";
import type { LoggerService, Principal, TokenVerifier } from "../../src/core";

const noopLogger: LoggerService = {
  debug: () => {},
  info: () => {},
  warn: () => {},
  error: () => {},
};

const fakeVerifier: TokenVerifier = {
  async verify(token: string): Promise<Principal> {
    if (token === "admin") {
      return {
        type: "user",
        subject: "admin-1",
        scopes: ["events:admin"],
      };
    }
    if (token === "unauthorized") {
      return {
        type: "user",
        subject: "user-1",
        scopes: [],
      };
    }
    throw new Error("Invalid token");
  },
};

function createTestApp() {
  const mockDeps: any = {
    ...(makeAccommodationDeps().dependencies as object),
    transportOptionGroupRepository: { listByEvent: async () => [] },
    eventRepository: {
      get: async (id: string) => ({
        id,
        name: "SELIA 2026",
        slug: "selia-2026",
      }),
    },
    registrationRepository: {
      listByEvent: async () => [],
    },
    schoolRepository: {
      get: async () => null,
    },
    categoryRepository: {
      listByEvent: async () => [],
    },
    subcategoryRepository: {
      listByCategory: async () => [],
    },
    participantDirectory: {
      findById: async () => null,
      ensureAllIds: async () => {}
    },
  };

  const app = new Hono<AppEnv>();
  app.use(
    "*",
    createAuthentication({
      tokenVerifier: fakeVerifier,
      loggerService: noopLogger,
    }),
  );
  app.use("*", createAuthGate());
  app.route("/", registrationRoutes(mockDeps));
  return app;
}

describe("Export HTTP Routes", () => {
  const app = createTestApp();
  const eventId = "e1111111-1111-1111-1111-111111111111";

  it("denies access to GET schema without token or proper scope", async () => {
    // No token
    const res1 = await app.request(
      `/events/${eventId}/export/participants/schema`,
    );
    expect(res1.status).toBe(401);

    // Wrong scope
    const res2 = await app.request(
      `/events/${eventId}/export/participants/schema`,
      {
        headers: { Authorization: "Bearer unauthorized" },
      },
    );
    expect(res2.status).toBe(403);
  });

  it("serves export schema definition to authorized admin", async () => {
    const res = await app.request(
      `/events/${eventId}/export/participants/schema`,
      {
        headers: { Authorization: "Bearer admin" },
      },
    );
    expect(res.status).toBe(200);

    const body = (await res.json()) as any;
    expect(body.schema).toBeDefined();
    expect(Array.isArray(body.schema.columns)).toBe(true);
    expect(body.schema.columns.length).toBeGreaterThanOrEqual(25);
    expect(
      body.schema.columns.some(
        (column: any) => column.id === "accommodationCompanyEik",
      ),
    ).toBe(true);
    expect(
      body.schema.columns.some(
        (column: any) => column.id === "transportCompanyEik",
      ),
    ).toBe(true);
    expect(
      body.schema.columns.some((column: any) => column.id === "companyEik"),
    ).toBe(false);
    expect(Array.isArray(body.schema.presets)).toBe(true);
    expect(body.schema.presets.some((p: any) => p.id === "badges")).toBe(true);
  });

  it("denies access to POST export without proper scope", async () => {
    const res = await app.request(`/events/${eventId}/export/participants`, {
      method: "POST",
      headers: {
        Authorization: "Bearer unauthorized",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({}),
    });
    expect(res.status).toBe(403);
  });

  it("generates and streams Excel binary on POST export for authorized admin", async () => {
    const res = await app.request(`/events/${eventId}/export/participants`, {
      method: "POST",
      headers: {
        Authorization: "Bearer admin",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        columns: ["code", "name", "schoolFullName"],
      }),
    });

    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toBe(
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    );
    expect(res.headers.get("Content-Disposition")).toContain(
      "participants-selia-2026",
    );

    const arrayBuffer = await res.arrayBuffer();
    expect(arrayBuffer.byteLength).toBeGreaterThan(0);
  });
});
