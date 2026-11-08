import { afterEach, describe, expect, setSystemTime, test } from "bun:test";
import { Hono } from "hono";
import { openAPIRouteHandler } from "hono-openapi";
import type { ServerDependencies } from "../../src/bootstrap/create-server-dependencies";
import {
  isDomainError,
  type Category,
  type Event,
  type LoggerService,
  type ParticipantProfile,
  type Registration,
} from "../../src/core";
import {
  createAuthentication,
  createAuthGate,
} from "../../src/http/middleware/auth-middleware";
import { requestContextMiddleware } from "../../src/http/middleware/request-context-middleware";
import { eventStatisticsRoutes } from "../../src/http/routes/event-statistics-routes";
import type { AppEnv } from "../../src/http/types";
import { withMainParticipation } from "../support/participations";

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

function createTestApp(dependencies: ServerDependencies) {
  const api = new Hono<AppEnv>()
    .use("*", requestContextMiddleware)
    .use(
      "*",
      createAuthentication({
        tokenVerifier: dependencies.tokenVerifier,
        loggerService: dependencies.loggerService,
      }),
    )
    .use("*", createAuthGate())
    .onError((error, c) => {
      if (isDomainError(error)) {
        return c.json({ message: error.message }, error.status);
      }
      return c.json({ message: "Възникна неочаквана грешка. Опитайте отново" }, 500);
    })
    .route("/", eventStatisticsRoutes(dependencies));

  api.get("/openapi.json", openAPIRouteHandler(api));

  return new Hono<AppEnv>().route("/api", api);
}

function request(
  app: ReturnType<typeof createTestApp>,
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
    /** Status assigned to each generated registration, cycling through the list. */
    statuses?: Registration["status"][];
    /** Called on every confirmed-count database read (to observe caching). */
    onCountQuery?: () => void;
  } = {},
): ServerDependencies {
  const selectedEvent = {
    id: "event-1",
    name: "Публично състезание",
    slug: "event-statistics",
    eventTypeId: null,
    status: options.status ?? "open",
  } as Event;
  const statuses = options.statuses ?? ["confirmed"];
  const registrations = Array.from(
    { length: options.registrationCount ?? 1 },
    (_, index) =>
      withMainParticipation({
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
        status: statuses[index % statuses.length]!,
      }) as unknown as Registration,
  );

  return {
    loggerService: noopLogger,
    rateLimitService: {
      consume: async ({ limit }: { limit: number }) => ({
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
      findBySlug: async (slug: string) =>
        options.eventExists === false || slug !== selectedEvent.slug
          ? null
          : selectedEvent,
    },
    registrationRepository: {
      listByEvent: async (eventId: string) =>
        eventId === selectedEvent.id ? registrations : [],
      countConfirmedByEvent: async (eventId: string) => {
        options.onCountQuery?.();
        return registrations.filter(
          (registration) =>
            registration.eventId === eventId && registration.status === "confirmed",
        ).length;
      },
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
      ensureAllIds: async () => {}
    },
  } as unknown as ServerDependencies;
}

const VALID_EVENT_ID = "00000000-0000-0000-0000-000000000001";

describe("GET /api/events/:idOrSlug/statistics", () => {
  test("needs no token, is enveloped, and unpaginated", async () => {
    const app = createTestApp(dependencies({ registrationCount: 105 }));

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
    expect(body.statistics.participants[0].category).toBe("Учител");

    const participant = body.statistics.participants[0];
    expect(Object.keys(participant).sort()).toEqual(
      [
        "category",
        "familyName",
        "givenName",
        "grade",
        "isConfirmed",
        "middleName",
        "settlement",
      ].sort(),
    );
    expect(
      (await request(app, `/events/${VALID_EVENT_ID}/statistics`)).status,
    ).toBe(404);
  });

  test("lists waitlisted and cancelled registrations with isConfirmed: false but does not count them", async () => {
    const app = createTestApp(
      dependencies({
        registrationCount: 3,
        statuses: ["confirmed", "waitlisted", "cancelled_by_participant"],
      }),
    );

    const response = await request(
      app,
      `/api/events/${VALID_EVENT_ID}/statistics`,
    );
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.statistics.summary.totalParticipants).toBe(1);
    expect(
      body.statistics.participants.map(
        (participant: { isConfirmed: boolean }) => participant.isConfirmed,
      ),
    ).toEqual([true, false, false]);
    expect(
      body.statistics.participants.map(
        (participant: { givenName: string }) => participant.givenName,
      ),
    ).toEqual(["Име subject-0", "Име subject-1", "Име subject-2"]);
  });

  test("keeps only each participant's latest registration", async () => {
    const deps = dependencies();
    const registration = (
      id: string,
      status: Registration["status"],
      createdAt: string,
    ) =>
      withMainParticipation({
        id,
        code: `code-${id}`,
        logtoSubject: "subject-repeat",
        eventId: VALID_EVENT_ID,
        participationRole: "teacher",
        categoryId: null,
        subcategoryId: null,
        grade: null,
        schoolId: null,
        settlement: "София",
        status,
        createdAt: new Date(createdAt),
      }) as unknown as Registration;
    const registrations = [
      registration("first", "cancelled_by_participant", "2026-01-01T10:00:00Z"),
      registration("latest", "confirmed", "2026-01-03T10:00:00Z"),
      registration("second", "cancelled_by_participant", "2026-01-02T10:00:00Z"),
    ];
    const app = createTestApp({
      ...deps,
      registrationRepository: {
        ...deps.registrationRepository,
        listByEvent: async () => registrations,
      },
    } as ServerDependencies);

    const response = await request(
      app,
      `/api/events/${VALID_EVENT_ID}/statistics`,
    );
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.statistics.summary.totalParticipants).toBe(1);
    expect(body.statistics.participants).toHaveLength(1);
    expect(body.statistics.participants[0].isConfirmed).toBe(true);
  });

  test("counts driver as chaperone and does not expose driver role in byRole", async () => {
    const deps = dependencies({ registrationCount: 2 });
    const registrations = [
      {
        id: "registration-driver",
        code: "code-driver",
        logtoSubject: "subject-driver",
        eventId: VALID_EVENT_ID,
        participationRole: "driver",
        categoryId: null,
        subcategoryId: null,
        grade: null,
        schoolId: null,
        settlement: "София",
        status: "confirmed",
      },
      {
        id: "registration-chaperone",
        code: "code-chaperone",
        logtoSubject: "subject-chaperone",
        eventId: VALID_EVENT_ID,
        participationRole: "chaperone",
        categoryId: null,
        subcategoryId: null,
        grade: null,
        schoolId: null,
        settlement: "Варна",
        status: "confirmed",
      },
    ].map((registration) => withMainParticipation(registration));
    deps.registrationRepository.listByEvent = async () =>
      registrations as any;

    const app = createTestApp(deps);
    const response = await request(
      app,
      `/api/events/${VALID_EVENT_ID}/statistics`,
    );
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.statistics.summary.totalParticipants).toBe(2);
    expect(
      body.statistics.byRole.find(
        (r: { role: string }) => r.role === "chaperone",
      )?.count,
    ).toBe(2);
    expect(
      body.statistics.byRole.some(
        (r: { role: string }) => r.role === "driver",
      ),
    ).toBe(false);
    expect(
      body.statistics.participants.every(
        (p: { category: string }) => p.category === "Придружител",
      ),
    ).toBe(true);
  });

  test.each(["open", "closed"] as const)(
    "serves an existing %s event without a token",
    async (status) => {
      const app = createTestApp(dependencies({ status }));
      const response = await request(
        app,
        `/api/events/${VALID_EVENT_ID}/statistics`,
      );
      expect(response.status).toBe(200);
    },
  );

  test("serves an existing event by slug", async () => {
    const app = createTestApp(dependencies());
    const response = await request(
      app,
      `/api/events/event-statistics/statistics`,
    );
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.statistics.event.slug).toBe("event-statistics");
    expect(body.statistics.summary.totalParticipants).toBe(1);
    expect(body.statistics.participants).toHaveLength(1);
  });

  test("returns 404 for an unknown slug", async () => {
    const app = createTestApp(dependencies());
    const response = await request(app, "/api/events/no-such-slug/statistics");
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ message: "Състезанието не е намерено" });
  });

  test.each([
    ["missing", { eventExists: false }],
    ["draft", { status: "draft" as const }],
  ])(
    "returns the standard 404 response for a %s event",
    async (_label, options) => {
      const app = createTestApp(dependencies(options));
      const response = await request(
        app,
        `/api/events/${VALID_EVENT_ID}/statistics`,
      );
      expect(response.status).toBe(404);
      expect(await response.json()).toEqual({ message: "Състезанието не е намерено" });
    },
  );

  test("allows all browser origins and supports preflight", async () => {
    const app = createTestApp(dependencies());
    const path = `/api/events/${VALID_EVENT_ID}/statistics`;

    for (const origin of [
      "https://contest.example.org",
      "https://example.com",
      "http://localhost:5180",
    ]) {
      const response = await request(app, path, { headers: { origin } });
      expect(response.headers.get("access-control-allow-origin")).toBe("*");
    }

    const preflight = await request(app, path, {
      method: "OPTIONS",
      headers: {
        origin: "https://contest.example.org",
        "access-control-request-method": "GET",
      },
    });
    expect(preflight.status).toBe(204);
    expect(preflight.headers.get("access-control-allow-origin")).toBe("*");
  });

  test("publishes the endpoint and safe response schema in OpenAPI", async () => {
    const app = createTestApp(dependencies());
    const response = await request(app, "/api/openapi.json");
    expect(response.status).toBe(200);
    const document = await response.json();
    const operation = document.paths["/events/{idOrSlug}/statistics"]?.get;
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
        "middleName",
        "settlement",
      ].sort(),
    );
  });
});

describe("GET /api/events/:idOrSlug/confirmed-count", () => {
  afterEach(() => setSystemTime());

  test("needs no token and returns only the confirmed count, cacheable for 60s", async () => {
    const app = createTestApp(
      dependencies({
        registrationCount: 6,
        statuses: ["confirmed", "waitlisted", "cancelled_by_participant"],
      }),
    );

    const response = await request(
      app,
      `/api/events/${VALID_EVENT_ID}/confirmed-count`,
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ confirmedCount: 2 });
    expect(response.headers.get("cache-control")).toBe("public, max-age=60");
  });

  test("serves an event by slug and 404s for a draft or unknown event", async () => {
    expect(
      (
        await request(
          createTestApp(dependencies()),
          "/api/events/event-statistics/confirmed-count",
        )
      ).status,
    ).toBe(200);
    expect(
      (
        await request(
          createTestApp(dependencies({ status: "draft" })),
          `/api/events/${VALID_EVENT_ID}/confirmed-count`,
        )
      ).status,
    ).toBe(404);
    expect(
      (
        await request(
          createTestApp(dependencies()),
          "/api/events/unknown-slug/confirmed-count",
        )
      ).status,
    ).toBe(404);
  });

  test("reuses the count for 30 seconds before querying again", async () => {
    let queries = 0;
    const app = createTestApp(
      dependencies({ onCountQuery: () => (queries += 1) }),
    );
    const path = `/api/events/${VALID_EVENT_ID}/confirmed-count`;

    setSystemTime(new Date("2026-10-04T12:00:00Z"));
    await request(app, path);
    setSystemTime(new Date("2026-10-04T12:00:29Z"));
    await request(app, path);
    expect(queries).toBe(1);

    setSystemTime(new Date("2026-10-04T12:00:31Z"));
    await request(app, path);
    expect(queries).toBe(2);
  });

  test("allows all browser origins and supports preflight", async () => {
    const app = createTestApp(dependencies());
    const path = `/api/events/${VALID_EVENT_ID}/confirmed-count`;

    const response = await request(app, path, {
      headers: { origin: "https://example.org" },
    });
    expect(response.headers.get("access-control-allow-origin")).toBe("*");

    const preflight = await request(app, path, {
      method: "OPTIONS",
      headers: {
        origin: "https://example.org",
        "access-control-request-method": "GET",
      },
    });
    expect(preflight.status).toBe(204);
  });
});
