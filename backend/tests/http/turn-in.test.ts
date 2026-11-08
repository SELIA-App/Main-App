import { describe, expect, test } from "bun:test";
import { Hono } from "hono";
import type { ServerDependencies } from "../../src/bootstrap/create-server-dependencies";
import type { Registration } from "../../src/core";
import { turnInRoutes } from "../../src/http/routes/turn-in-routes";
import type { AppEnv } from "../../src/http/types";
import { withMainParticipation } from "../support/participations";

const EVENT_ID = "11111111-1111-4111-8111-111111111111";
const REGISTRATION_ID = "22222222-2222-4222-8222-222222222222";

const registration = withMainParticipation({
  id: REGISTRATION_ID,
  eventId: EVENT_ID,
  logtoSubject: "participant-1",
  code: "00123",
  status: "confirmed",
  turnedInAt: null,
  createdAt: new Date("2026-10-01T10:00:00Z"),
  updatedAt: new Date("2026-10-01T10:00:00Z"),
}) as unknown as Registration;

function createTestApp(scopes: string[]) {
  const updates: Record<string, unknown>[] = [];
  const changes: unknown[] = [];
  const dependencies = {
    scoringActivityLog: {
      scoringChanged: (change: unknown) => changes.push(change),
    },
    registrationRepository: {
      listByEvent: async () => [
        registration,
        withMainParticipation({
          ...registration,
          id: "33333333-3333-4333-8333-333333333333",
          logtoSubject: "cancelled-1",
          status: "cancelled_by_admin",
        }) as unknown as Registration,
      ],
      get: async (id: string) => (id === REGISTRATION_ID ? registration : null),
    },
    participationRepository: {
      updateMain: async (_registrationId: string, input: Record<string, unknown>) => {
        updates.push(input);
        return null;
      },
    },
    participantLogisticsRepository: {
      findByRegistration: async () => null,
    },
    categoryRepository: { get: async () => null },
    scoreRepository: { listByRegistrationIds: async () => [] },
    unitOfWork: {
      run: (work: (scope: unknown) => Promise<unknown>) => work(dependencies),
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
  test("scoring:turn-in can set the server timestamp", async () => {
    const { app, updates, changes } = createTestApp(["scoring:turn-in"]);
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

  test("events:admin alone cannot change turn-in state", async () => {
    const { app, updates } = createTestApp(["events:admin"]);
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
