import { describe, expect, test } from "bun:test";
import { Hono } from "hono";
import type {
  AuditEntry,
  CreateAuditEntryInput,
  LoggerService,
  Principal,
  TokenVerifier,
} from "../../src/core";
import { DomainError } from "../../src/core";
import { createAuditMiddleware } from "../../src/http/middleware/audit-middleware";
import {
  createAuthentication,
  createAuthGate,
} from "../../src/http/middleware/auth-middleware";
import type { AppEnv } from "../../src/http/types";

/**
 * The audit trail is default-on: every successful authenticated write is
 * recorded without the route opting in, self-service bodies are not retained,
 * and nothing is recorded for reads or failures.
 */

const noopLogger: LoggerService = {
  debug: () => {},
  info: () => {},
  warn: () => {},
  error: () => {},
};

const EVENT = "11111111-1111-4111-8111-111111111111";
const REG = "22222222-2222-4222-8222-222222222222";
const ROOM = "33333333-3333-4333-8333-333333333333";
const CAT = "44444444-4444-4444-8444-444444444444";

const fakeVerifier: TokenVerifier = {
  async verify(token: string): Promise<Principal> {
    if (token === "m2m") return { type: "service", subject: "svc", scopes: [] };
    if (token !== "staff") throw new Error("invalid token");
    return { type: "user", subject: "staff-subject", scopes: [] };
  },
};

class Conflict extends DomainError {
  readonly status = 409 as const;
}

function buildApp(options: { failRecord?: boolean; withStaticCatchAll?: boolean } = {}) {
  const recorded: CreateAuditEntryInput[] = [];
  const errors: unknown[] = [];

  const api = new Hono<AppEnv>()
    .use(
      "*",
      createAuthentication({ tokenVerifier: fakeVerifier, loggerService: noopLogger }),
    )
    .use("*", createAuthGate())
    .use(
      "*",
      createAuditMiddleware({
        auditLogRepository: {
          async record(entry) {
            if (options.failRecord) throw new Error("db down");
            recorded.push(entry);
            return { ...entry, id: "a", seq: recorded.length, createdAt: new Date() } as AuditEntry;
          },
          list: async () => [],
          listActors: async () => [],
        },
        registrationRepository: {
          get: async (id: string) => (id === REG ? { id: REG, eventId: EVENT } : null),
        } as never,
        roomRepository: {
          get: async (id: string) =>
            id === ROOM ? { id: ROOM, eventHotelId: "eh-1" } : null,
        } as never,
        eventHotelRepository: {
          get: async (id: string) => (id === "eh-1" ? { id, eventId: EVENT } : null),
        } as never,
        categoryRepository: {
          get: async (id: string) => (id === CAT ? { id: CAT, eventId: EVENT } : null),
        } as never,
        loggerService: { ...noopLogger, error: (entry) => errors.push(entry) },
      }),
    )
    .onError((error, c) =>
      error instanceof DomainError
        ? c.json({ message: error.message }, error.status)
        : c.json({ message: "boom" }, 500),
    )
    .patch("/events/:eventId/participants/:registrationId/payment", async (c) => {
      await c.req.json();
      return c.json({ ok: true });
    })
    .get("/events/:eventId/accommodation/participants", (c) => c.json({}))
    .post("/events/:eventId/registrations", async (c) => {
      await c.req.json();
      return c.json({ registration: { id: REG, eventId: c.req.param("eventId") } }, 201);
    })
    .patch("/me/profile", async (c) => {
      await c.req.json();
      return c.json({});
    })
    .patch("/categories/:id", async (c) => {
      await c.req.json();
      return c.json({});
    })
    .patch("/registrations/:id", async (c) => {
      await c.req.json();
      return c.json({});
    })
    .patch("/registrations/:id/profile", async (c) => {
      await c.req.json();
      return c.body(null, 204);
    })
    .put("/rooms/:roomId/occupants", async (c) => {
      await c.req.json();
      return c.json({});
    })
    .post("/events/:eventId/accommodation/placement-preview", (c) => c.json({}))
    .post("/events/:eventId/team/accounts", async (c) => {
      await c.req.json();
      return c.json({}, 201);
    })
    .post("/judges/import/preview", async (c) => {
      await c.req.json();
      return c.json({ rows: [] });
    })
    .post("/judges/import", async (c) => {
      await c.req.json();
      return c.json({ result: {} }, 201);
    })
    .post("/events/:eventId/export/participant-table", async (c) => {
      await c.req.json();
      return c.body("xlsx");
    })
    .post("/no-op", (c) => {
      c.set("auditSkip", true);
      return c.json({});
    })
    .post("/conflict", () => {
      throw new Conflict("nope");
    });

  const app = new Hono<AppEnv>().route("/api", api);
  if (options.withStaticCatchAll) {
    app.use("/*", async (_c, next) => {
      await next();
    });
    app.get("/*", (c) => c.text("html"));
  }
  return { app, recorded, errors };
}

const send = (
  app: Hono<AppEnv>,
  method: string,
  path: string,
  body?: unknown,
  token: string | null = "staff",
) =>
  app.request(`/api${path}`, {
    method,
    headers: {
      "content-type": "application/json",
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

describe("audit middleware", () => {
  test("records a staff write with route, params, body and actor", async () => {
    const { app, recorded } = buildApp();
    const res = await send(
      app,
      "PATCH",
      `/events/${EVENT}/participants/${REG}/payment`,
      { transportOnBusStatus: "cash" },
    );

    expect(res.status).toBe(200);
    expect(recorded).toEqual([
      {
        eventId: EVENT,
        registrationId: REG,
        actorSubject: "staff-subject",
        actorKind: "user",
        method: "PATCH",
        route: "/events/:eventId/participants/:registrationId/payment",
        params: { eventId: EVENT, registrationId: REG },
        body: { transportOnBusStatus: "cash" },
        status: 200,
      },
    ]);
  });

  test("reads, failures and compute-only POSTs are not recorded", async () => {
    const { app, recorded } = buildApp();
    await send(app, "GET", `/events/${EVENT}/accommodation/participants`);
    await send(app, "POST", "/conflict", {});
    await send(app, "POST", `/events/${EVENT}/accommodation/placement-preview`, {});
    expect(recorded).toEqual([]);
  });

  test("a write whose handler set auditSkip is not recorded", async () => {
    const { app, recorded } = buildApp();
    const res = await send(app, "POST", "/no-op", {});
    expect(res.status).toBe(200);
    expect(recorded).toEqual([]);
  });

  test("anonymous requests are not recorded", async () => {
    const { app, recorded } = buildApp();
    const res = await send(
      app,
      "PATCH",
      `/events/${EVENT}/participants/${REG}/payment`,
      {},
      null,
    );
    expect(res.status).toBe(401);
    expect(recorded).toEqual([]);
  });

  test("initial registration retains its body and resolves registrationId, while self-service profile edits do not retain body", async () => {
    const { app, recorded } = buildApp();
    const regPayload = { guardianPhoneNumber: "0888" };
    await send(app, "POST", `/events/${EVENT}/registrations`, regPayload);
    await send(app, "PATCH", "/me/profile", { givenName: "Мария" });

    expect(recorded.map((entry) => [entry.route, entry.body, entry.registrationId])).toEqual([
      ["/events/:eventId/registrations", regPayload, REG],
      ["/me/profile", null, null],
    ]);
  });

  test("the participant table export is recorded without the participants' data", async () => {
    const { app, recorded } = buildApp();
    await send(app, "POST", `/events/${EVENT}/export/participant-table`, {
      lines: [{ kind: "row", cells: ["P01", "maria@example.com"] }],
    });
    expect(recorded.map((entry) => [entry.route, entry.eventId, entry.body])).toEqual([
      ["/events/:eventId/export/participant-table", EVENT, null],
    ]);
  });

  test("a new team account is recorded with its names only", async () => {
    const { app, recorded } = buildApp();
    await send(app, "POST", `/events/${EVENT}/team/accounts`, {
      givenName: "Мария",
      familyName: "Иванова",
      email: "maria@example.com",
      phone: "0888",
    });
    expect(recorded.map((entry) => entry.body)).toEqual([
      { givenName: "Мария", familyName: "Иванова" },
    ]);
  });

  test("jurors added from a CSV are recorded with the new names and the existing ids only", async () => {
    const { app, recorded } = buildApp();
    const rows = [{ givenName: "Мария", familyName: "Иванова", email: "maria@example.com", phone: "0888" }];
    await send(app, "POST", "/judges/import/preview", { rows });
    await send(app, "POST", "/judges/import", { create: rows, existing: ["bob"] });
    expect(recorded.map((entry) => [entry.route, entry.body])).toEqual([
      [
        "/judges/import",
        { create: [{ givenName: "Мария", familyName: "Иванова" }], existing: ["bob"] },
      ],
    ]);
  });

  test("records the changed fields of an admin profile correction", async () => {
    const { app, recorded } = buildApp();
    const body = { givenName: "Мария", birthdate: "2008-05-01" };
    await send(app, "PATCH", `/registrations/${REG}/profile`, body);
    expect(recorded).toMatchObject([{
      route: "/registrations/:id/profile",
      eventId: EVENT,
      registrationId: REG,
      actorSubject: "staff-subject",
      body,
    }]);
  });

  test("looks up the event for routes that address a row by its own id", async () => {
    const { app, recorded } = buildApp();
    await send(app, "PATCH", `/registrations/${REG}`, { grade: 9 });
    await send(app, "PUT", `/rooms/${ROOM}/occupants`, { registrationIds: [REG] });
    await send(app, "PATCH", `/categories/${CAT}`, { name: "Информатика" });

    expect(recorded.map((entry) => [entry.eventId, entry.registrationId])).toEqual([
      [EVENT, REG],
      [EVENT, null],
      [EVENT, null],
    ]);
  });

  test("service principals are recorded as such", async () => {
    const { app, recorded } = buildApp();
    await send(
      app,
      "PATCH",
      `/events/${EVENT}/participants/${REG}/payment`,
      {},
      "m2m",
    );
    expect(recorded[0]?.actorKind).toBe("service");
  });

  test("oversized bodies are truncated", async () => {
    const { app, recorded } = buildApp();
    await send(app, "PATCH", `/events/${EVENT}/participants/${REG}/payment`, {
      blob: "x".repeat(20_000),
    });
    expect(recorded[0]?.body).toEqual({ truncated: true, bytes: expect.any(Number) });
  });

  test("a failure to record is logged and does not fail the request", async () => {
    const { app, errors } = buildApp({ failRecord: true });
    const res = await send(
      app,
      "PATCH",
      `/events/${EVENT}/participants/${REG}/payment`,
      {},
    );
    expect(res.status).toBe(200);
    expect(errors).toHaveLength(1);
  });

  test("records correct route pattern even with catch-all static middleware present (production parity)", async () => {
    const { app, recorded } = buildApp({ withStaticCatchAll: true });
    const res = await send(
      app,
      "PATCH",
      `/events/${EVENT}/participants/${REG}/payment`,
      { transportOnBusStatus: "cash" },
    );

    expect(res.status).toBe(200);
    expect(recorded).toHaveLength(1);
    expect(recorded[0]?.route).toBe(
      "/events/:eventId/participants/:registrationId/payment",
    );
  });
});
