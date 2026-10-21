import { describe, expect, test } from "bun:test";
import { Hono } from "hono";
import type { ServerDependencies } from "../../src/bootstrap/create-server-dependencies";
import type { Registration } from "../../src/core";
import { turnInRoutes } from "../../src/http/routes/turn-in-routes";
import type { AppEnv } from "../../src/http/types";

const EVENT_ID = "11111111-1111-4111-8111-111111111111";
const REGISTRATION_ID = "22222222-2222-4222-8222-222222222222";

const registration = {
  id: REGISTRATION_ID,
  eventId: EVENT_ID,
  logtoSubject: "participant-1",
  code: "00123",
  status: "confirmed",
  turnedInAt: null,
  createdAt: new Date("2026-10-01T10:00:00Z"),
  updatedAt: new Date("2026-10-01T10:00:00Z"),
} as Registration;

function createTestApp(scopes: string[]) {
  const updates: Record<string, unknown>[] = [];
  const changes: unknown[] = [];
  const dependencies = {
    scoringRealtime: {
      scoringChanged: (change: unknown) => changes.push(change),
    },
    registrationRepository: {
      listByEvent: async () => [
        registration,
        {
          ...registration,
          id: "33333333-3333-4333-8333-333333333333",
          logtoSubject: "cancelled-1",
          status: "cancelled_by_admin",
        },
      ],
      get: async (id: string) => (id === REGISTRATION_ID ? registration : null),
      update: async (_id: string, input: Record<string, unknown>) => {
        updates.push(input);
        return { ...registration, ...input };
      },
    },
    participantDirectory: {
      ensureAllIds: async () => {},
      findById: async () => ({
        givenName: "Мария",
        middleName: "Иванова",
        familyName: "Петрова",
      }),
    },
  } as unknown as ServerDependencies;

  const app = new Hono<AppEnv>();
  app.use("*", async (c, next) => {
    c.set("principal", { type: "user", subject: "staff-1", scopes });
    return next();
  });
  app.route("/", turnInRoutes(dependencies));
  return { app, updates, changes };
}

describe("work-submission routes", () => {
  test("manage:turn-in can read the named active roster without manage:scores", async () => {
    const { app } = createTestApp(["manage:turn-in"]);
    const response = await app.request(`/events/${EVENT_ID}/turn-ins`);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      participants: [
        {
          registrationId: REGISTRATION_ID,
          code: "00123",
          fullName: "Мария Иванова Петрова",
          turnedInAt: null,
        },
      ],
    });
  });

  test("manage:scores alone cannot read the turn-in roster", async () => {
    const { app } = createTestApp(["manage:scores"]);
    const response = await app.request(`/events/${EVENT_ID}/turn-ins`);
    expect(response.status).toBe(403);
  });

  test("manage:turn-in can set the server timestamp", async () => {
    const { app, updates, changes } = createTestApp(["manage:turn-in"]);
    const response = await app.request(
      `/registrations/${REGISTRATION_ID}/turn-in`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ turnedIn: true }),
      },
    );

    expect(response.status).toBe(200);
    expect(updates).toHaveLength(1);
    expect(updates[0]?.turnedInAt).toBeInstanceOf(Date);
    // Open scoring boards are told to refresh.
    expect(changes).toEqual([
      {
        registrationId: REGISTRATION_ID,
        kind: "turned_in",
        actorSubject: "staff-1",
      },
    ]);
  });

  test("manage:registrations alone cannot change turn-in state", async () => {
    const { app, updates } = createTestApp(["manage:registrations"]);
    const response = await app.request(
      `/registrations/${REGISTRATION_ID}/turn-in`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ turnedIn: true }),
      },
    );

    expect(response.status).toBe(403);
    expect(updates).toHaveLength(0);
  });
});
