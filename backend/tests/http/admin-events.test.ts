import { describe, expect, test } from "bun:test";
import { Hono } from "hono";
import type { ServerDependencies } from "../../src/bootstrap/create-server-dependencies";
import type {
  Event,
  LoggerService,
  TokenVerifier,
} from "../../src/core";
import {
  createAuthentication,
  createAuthGate,
} from "../../src/http/middleware/auth-middleware";
import { eventRoutes } from "../../src/http/routes/event-routes";
import type { AppEnv } from "../../src/http/types";

/** `GET /admin/events` — the shared staff event picker. */

const noopLogger: LoggerService = {
  debug: () => {},
  info: () => {},
  warn: () => {},
  error: () => {},
};

const scopesByToken: Record<string, string[]> = {
  organizer: ["events:admin"],
  desk: ["accommodation:arrivals"],
  juror: ["scoring:jury"],
  "juror-turn-in": ["scoring:jury", "scoring:turn-in"],
  participant: [],
  reader: ["service:read-scores"],
};

const tokenVerifier: TokenVerifier = {
  verify: async (token) => {
    const scopes = scopesByToken[token];
    if (!scopes) throw new Error("invalid token");
    return { type: "user", subject: token, scopes };
  },
};

const eventA = { id: "event-a", slug: "a" } as Event;
const eventB = { id: "event-b", slug: "b" } as Event;

function buildApp() {
  const dependencies = {
    tokenVerifier,
    loggerService: noopLogger,
    eventRepository: { getAll: async () => [eventA, eventB] },
    juryAssignmentRepository: {
      // Only the "juror" and "juror-turn-in" subjects are assigned, to event A.
      listBySubject: async (subject: string) =>
        subject.startsWith("juror") ? [{ eventId: eventA.id }] : [],
    },
  } as unknown as ServerDependencies;

  const api = new Hono<AppEnv>()
    .use("*", createAuthentication({ tokenVerifier, loggerService: noopLogger }))
    .use("*", createAuthGate())
    .route("/", eventRoutes(dependencies));
  return new Hono<AppEnv>().route("/api", api);
}

async function listFor(token: string) {
  const res = await buildApp().request("/api/admin/events", {
    headers: { Authorization: `Bearer ${token}` },
  });
  const body = res.status === 200 ? ((await res.json()) as { events: Event[] }) : null;
  return { status: res.status, ids: body?.events.map((e) => e.id) };
}

describe("GET /api/admin/events", () => {
  test("any staff permission sees every event", async () => {
    expect(await listFor("organizer")).toEqual({
      status: 200,
      ids: ["event-a", "event-b"],
    });
    expect(await listFor("desk")).toEqual({
      status: 200,
      ids: ["event-a", "event-b"],
    });
  });

  test("a holder of only scoring:jury sees just the events they are assigned to", async () => {
    expect(await listFor("juror")).toEqual({ status: 200, ids: ["event-a"] });
  });

  test("a juror with another staff permission sees every event", async () => {
    expect(await listFor("juror-turn-in")).toEqual({
      status: 200,
      ids: ["event-a", "event-b"],
    });
  });

  test("without a staff permission it is forbidden", async () => {
    expect((await listFor("participant")).status).toBe(403);
    expect((await listFor("reader")).status).toBe(403);
  });
});
