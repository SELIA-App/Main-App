import { describe, expect, test } from "bun:test";
import type { ServerDependencies } from "../../src/bootstrap/create-server-dependencies";
import type {
  Category,
  Event,
  LoggerService,
  ParticipantProfile,
  Registration,
} from "../../src/core";
import { createApp } from "../../src/http/create-app";

const noopLogger: LoggerService = {
  debug: () => {},
  info: () => {},
  warn: () => {},
  error: () => {},
};

const bunTestEnv = {
  requestIP: () => ({
    address: "127.0.0.1",
    family: "IPv4",
    port: 12345,
  }),
};

function request(
  app: ReturnType<typeof createApp>,
  path: string,
  init?: RequestInit,
) {
  return app.request(path, init, bunTestEnv as never);
}

function dependencies(
  options: {
    status?: Event["status"];
    eventExists?: boolean;
    registrationCount?: number;
  } = {},
): ServerDependencies {
  const selectedEvent = {
    id: "event-1",
    name: "Публично състезание",
    slug: "event-statistics",
    eventTypeId: null,
    status: options.status ?? "open",
  } as Event;
  const registrations = Array.from(
    { length: options.registrationCount ?? 1 },
    (_, index) =>
      ({
        id: `registration-${index}`,
        code: `code-${index}`,
        logtoSubject: `subject-${index}`,
        eventId: selectedEvent.id,
        participationRole: "teacher",
        categoryId: null,
        subcategoryId: null,
        grade: null,
        schoolId: null,
        settlement: "София",
        attended: false,
        status: "confirmed",
      }) as Registration,
  );

  return {
    loggerService: noopLogger,
    rateLimitService: {
      consume: async ({ limit }) => ({
        allowed: true,
        limit,
        remaining: limit - 1,
        resetAt: Date.now() + 60_000,
        retryAfterSeconds: 0,
      }),
    },
    tokenVerifier: {
      verify: async () => {
        throw new Error("A token is not required");
      },
    },
    eventRepository: {
      get: async () => (options.eventExists === false ? null : selectedEvent),
    },
    registrationRepository: {
      listByEvent: async () => registrations,
    },
    categoryRepository: {
      listByEvent: async (): Promise<Category[]> => [],
      listByEventType: async (): Promise<Category[]> => [],
    },
    subcategoryRepository: {
      listByCategory: async () => [],
    },
    participantDirectory: {
      findById: async (subject: string) =>
        ({
          id: subject,
          givenName: `Име ${subject}`,
          familyName: "Фамилия",
        }) as ParticipantProfile,
    },
  } as unknown as ServerDependencies;
}

const VALID_EVENT_ID = "00000000-0000-0000-0000-000000000001";

describe("GET /api/events/:eventId/statistics", () => {
  test("needs no token, is mounted under /api, enveloped, and unpaginated", async () => {
    const app = createApp(dependencies({ registrationCount: 105 }));

    const response = await request(
      app,
      `/api/events/${VALID_EVENT_ID}/statistics`,
    );
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(Object.keys(body)).toEqual(["statistics"]);
    expect(body.statistics.summary.totalParticipants).toBe(105);
    expect(body.statistics.participants).toHaveLength(105);
    expect(body.statistics.participants[0].isConfirmed).toBe(true);
    expect(body.statistics.participants[0].category).toBe("teacher");

    const participant = body.statistics.participants[0];
    expect(Object.keys(participant).sort()).toEqual(
      [
        "category",
        "familyName",
        "givenName",
        "grade",
        "isConfirmed",
        "settlement",
      ].sort(),
    );
    expect(
      (await request(app, `/events/${VALID_EVENT_ID}/statistics`)).status,
    ).toBe(404);
  });

  test.each(["open", "closed"] as const)(
    "serves an existing %s event without a token",
    async (status) => {
      const app = createApp(dependencies({ status }));
      const response = await request(
        app,
        `/api/events/${VALID_EVENT_ID}/statistics`,
      );
      expect(response.status).toBe(200);
    },
  );

  test("returns 400 for a malformed event id", async () => {
    const app = createApp(dependencies());
    const response = await request(
      app,
      "/api/events/not-a-valid-uuid/statistics",
    );
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ message: "Invalid event id" });
  });

  test.each([
    ["missing", { eventExists: false }],
    ["draft", { status: "draft" as const }],
  ])(
    "returns the standard 404 response for a %s event",
    async (_label, options) => {
      const app = createApp(dependencies(options));
      const response = await request(
        app,
        `/api/events/${VALID_EVENT_ID}/statistics`,
      );
      expect(response.status).toBe(404);
      expect(await response.json()).toEqual({ message: "Event not found" });
    },
  );

  test("allows only the configured browser origins and supports preflight", async () => {
    const app = createApp(dependencies());
    const path = `/api/events/${VALID_EVENT_ID}/statistics`;

    for (const origin of [
      "https://contest.example.org",
      "http://localhost:5180",
    ]) {
      const response = await request(app, path, { headers: { origin } });
      expect(response.headers.get("access-control-allow-origin")).toBe(origin);
    }

    const denied = await request(app, path, {
      headers: { origin: "https://example.com" },
    });
    expect(denied.headers.get("access-control-allow-origin")).toBeNull();

    const preflight = await request(app, path, {
      method: "OPTIONS",
      headers: {
        origin: "https://contest.example.org",
        "access-control-request-method": "GET",
      },
    });
    expect(preflight.status).toBe(204);
    expect(preflight.headers.get("access-control-allow-origin")).toBe(
      "https://contest.example.org",
    );
  });

  test("publishes the endpoint and safe response schema in OpenAPI", async () => {
    const app = createApp(dependencies());
    const response = await request(app, "/api/openapi.json");
    expect(response.status).toBe(200);
    const document = await response.json();
    const operation =
      document.paths["/events/{eventId}/statistics"]?.get;
    expect(operation).toBeDefined();
    expect(operation.security).toBeUndefined();

    const properties =
      operation.responses["200"].content["application/json"].schema.properties
        .statistics.properties.participants.items.properties;
    expect(Object.keys(properties).sort()).toEqual(
      [
        "category",
        "familyName",
        "givenName",
        "grade",
        "isConfirmed",
        "settlement",
      ].sort(),
    );
  });
});
