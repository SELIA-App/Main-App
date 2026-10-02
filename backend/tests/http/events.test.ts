import { describe, expect, test } from "bun:test";
import { Hono } from "hono";
import type { ServerDependencies } from "../../src/bootstrap/create-server-dependencies";
import {
  isDomainError,
  type Category,
  type CreateCategoryInput,
  type CreateSubcategoryInput,
  type Event,
  type EventRepository,
  type EventType,
  type LoggerService,
  type Subcategory,
  type TokenVerifier,
  type UnitOfWork,
} from "../../src/core";
import {
  createAuthentication,
  createAuthGate,
} from "../../src/http/middleware/auth-middleware";
import { requestContextMiddleware } from "../../src/http/middleware/request-context-middleware";
import { eventRoutes } from "../../src/http/routes/event-routes";
import { eventStatisticsRoutes } from "../../src/http/routes/event-statistics-routes";
import type { AppEnv } from "../../src/http/types";

const noopLogger: LoggerService = {
  debug: () => {},
  info: () => {},
  warn: () => {},
  error: () => {},
};

const adminTokenVerifier: TokenVerifier = {
  verify: async () => ({
    type: "user",
    subject: "admin-user",
    scopes: ["manage:events", "delete:events"],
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
      return c.json({ message: "Internal Server Error" }, 500);
    })
    .route("/", eventRoutes(dependencies))
    .route("/", eventStatisticsRoutes(dependencies));

  return new Hono<AppEnv>().route("/api", api);
}

describe("Event creation and category lifecycle HTTP routes", () => {
  const TYPE_ID = "9bfe9877-c1d6-4bb0-b41a-d1bafadf4bdb";

  const templateCategories: Category[] = [
    {
      id: "template-cat-1",
      eventTypeId: TYPE_ID,
      eventId: null,
      name: "Информатика",
      slug: "informatika",
      scoreTemplate: {
        criteria: [{ label: "Задача", maxPoints: 100, computed: true, minScore: 0 }],
      },
      createdAt: new Date(),
      updatedAt: new Date(),
    },
  ];

  const templateSubcategories: Subcategory[] = [
    {
      id: "template-sub-1",
      categoryId: "template-cat-1",
      name: "8–9 клас",
      minGrade: 8,
      maxGrade: 9,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
  ];

  function setupInMemoryEnv() {
    const events: Event[] = [];
    const categories: Category[] = [...templateCategories];
    const subcategories: Subcategory[] = [...templateSubcategories];
    let catIdSeq = 0;
    let subIdSeq = 0;

    const eventRepository = {
      findBySlug: async (slug: string) => events.find((e) => e.slug === slug) ?? null,
      get: async (id: string) => events.find((e) => e.id === id) ?? null,
      getAll: async () => [...events],
      create: async (input: Record<string, unknown>) => {
        const row = {
          id: crypto.randomUUID(),
          ...input,
          createdAt: new Date(),
          updatedAt: new Date(),
        } as Event;
        events.push(row);
        return row;
      },
      update: async (id: string, patch: Partial<Event>) => {
        const idx = events.findIndex((e) => e.id === id);
        if (idx === -1) return null;
        events[idx] = { ...events[idx]!, ...patch, updatedAt: new Date() };
        return events[idx]!;
      },
    } as unknown as EventRepository;

    const eventTypeRepository = {
      get: async (id: string): Promise<EventType | null> =>
        id === TYPE_ID
          ? {
              id: TYPE_ID,
              name: "SELIA IT",
              slug: "selia-it",
              createdAt: new Date(),
              updatedAt: new Date(),
            }
          : null,
    };

    const categoryRepository = {
      listByEventType: async (typeId: string) =>
        categories.filter((c) => c.eventTypeId === typeId),
      listByEvent: async (eventId: string) =>
        categories.filter((c) => c.eventId === eventId),
      create: async (input: CreateCategoryInput) => {
        const row: Category = {
          id: `cat-${++catIdSeq}`,
          eventId: input.eventId ?? null,
          eventTypeId: input.eventTypeId ?? null,
          name: input.name,
          slug: input.slug,
          scoreTemplate: input.scoreTemplate ?? null,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        categories.push(row);
        return row;
      },
    };

    const subcategoryRepository = {
      listByCategory: async (categoryId: string) =>
        subcategories.filter((s) => s.categoryId === categoryId),
      create: async (input: CreateSubcategoryInput) => {
        const row: Subcategory = {
          id: `sub-${++subIdSeq}`,
          categoryId: input.categoryId,
          name: input.name,
          minGrade: input.minGrade ?? null,
          maxGrade: input.maxGrade ?? null,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        subcategories.push(row);
        return row;
      },
    };

    const unitOfWork: UnitOfWork = {
      run: async <T>(work: (scope: any) => Promise<T>) => {
        const scope = {
          eventRepository,
          eventTypeRepository,
          categoryRepository,
          subcategoryRepository,
          eventHotelRepository: { listByEvent: async () => [] },
          roomRepository: { listByEventHotels: async () => [] },
        };
        return work(scope);
      },
    };

    const deps = {
      tokenVerifier: adminTokenVerifier,
      loggerService: noopLogger,
      unitOfWork,
      eventRepository,
      eventTypeRepository,
      categoryRepository,
      subcategoryRepository,
      registrationRepository: { listByEvent: async () => [] },
      schoolRepository: { listByIds: async () => [] },
      schoolTypeRepository: { getAll: async () => [] },
      participantDirectory: { getProfiles: async () => new Map(), ensureAllIds: async () => {} },
    } as unknown as ServerDependencies;

    return { deps, events, categories, subcategories };
  }

  test("POST /api/events with event type creates event and copies categories and subcategories", async () => {
    const { deps, categories, subcategories } = setupInMemoryEnv();
    const app = createTestApp(deps);

    const res = await app.request("/api/events", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer admin-token",
      },
      body: JSON.stringify({
        name: "SELIA IT 2026",
        eventTypeId: TYPE_ID,
        status: "open",
        startsAt: "2026-11-01T00:00:00.000Z",
        endsAt: "2026-11-03T00:00:00.000Z",
      }),
    });

    expect(res.status).toBe(201);
    const body = (await res.json()) as { event: Event };
    expect(body.event.name).toBe("SELIA IT 2026");
    expect(body.event.eventTypeId).toBe(TYPE_ID);

    const eventOwnedCats = categories.filter((c) => c.eventId === body.event.id);
    expect(eventOwnedCats).toHaveLength(1);
    expect(eventOwnedCats[0]!.eventTypeId).toBeNull();
    expect(eventOwnedCats[0]!.name).toBe("Информатика");

    const eventOwnedSubs = subcategories.filter(
      (s) => s.categoryId === eventOwnedCats[0]!.id,
    );
    expect(eventOwnedSubs).toHaveLength(1);
    expect(eventOwnedSubs[0]!.name).toBe("8–9 клас");

    // Anonymous request receives 401
    const unauthCatRes = await app.request(`/api/events/${body.event.id}/categories`);
    expect(unauthCatRes.status).toBe(401);

    // Fetch categories via authenticated route
    const catRes = await app.request(`/api/events/${body.event.id}/categories`, {
      headers: { Authorization: "Bearer admin-token" },
    });
    expect(catRes.status).toBe(200);
    const catBody = (await catRes.json()) as { categories: Category[] };
    expect(catBody.categories).toHaveLength(1);
    expect(catBody.categories[0]!.eventId).toBe(body.event.id);
    expect(catBody.categories[0]!.eventTypeId).toBeNull();

    // Manual copy endpoint does not exist (no legacy endpoints)
    const copyRes = await app.request(
      `/api/events/${body.event.id}/categories/copy-defaults`,
      {
        method: "POST",
        headers: { Authorization: "Bearer admin-token" },
      },
    );
    expect(copyRes.status).toBe(404);
  });

  test("PATCH /api/events/:id ignores eventTypeId and cannot alter event type", async () => {
    const { deps, events } = setupInMemoryEnv();
    const eventOrigId = crypto.randomUUID();
    events.push({
      id: eventOrigId,
      name: "Original Name",
      slug: "original-name",
      eventTypeId: TYPE_ID,
      status: "open",
      startsAt: new Date("2026-11-01T00:00:00.000Z"),
      endsAt: new Date("2026-11-03T00:00:00.000Z"),
      registrationOpensAt: null,
      registrationClosesAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const app = createTestApp(deps);

    const res = await app.request(`/api/events/${eventOrigId}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer admin-token",
      },
      body: JSON.stringify({
        name: "Renamed Event",
        eventTypeId: "00000000-0000-0000-0000-000000000000",
      }),
    });

    expect(res.status).toBe(200);
    const body = (await res.json()) as { event: Event };
    expect(body.event.name).toBe("Renamed Event");
    // eventTypeId remains original and was NOT altered
    expect(body.event.eventTypeId).toBe(TYPE_ID);
    expect(events[0]!.eventTypeId).toBe(TYPE_ID);
  });

  test("POST /api/events rolls back event creation if category copying fails", async () => {
    let eventCreatedInTx = false;
    let txRolledBack = false;

    const unitOfWork: UnitOfWork = {
      run: async <T>(work: (scope: any) => Promise<T>) => {
        try {
          const scope = {
            eventRepository: {
              findBySlug: async () => null,
              getAll: async () => [],
              create: async (input: Record<string, unknown>) => {
                eventCreatedInTx = true;
                return { id: "fail-event", ...input } as Event;
              },
            },
            eventTypeRepository: {
              get: async () => ({ id: TYPE_ID }),
            },
            categoryRepository: {
              listByEventType: async () => [templateCategories[0]!],
              create: async () => {
                throw new Error("Simulated category DB failure");
              },
            },
            subcategoryRepository: {
              listByCategory: async () => [],
              create: async () => ({} as Subcategory),
            },
            eventHotelRepository: { listByEvent: async () => [] },
            roomRepository: { listByEventHotels: async () => [] },
          };
          return await work(scope);
        } catch (e) {
          txRolledBack = true;
          throw e;
        }
      },
    };

    const deps = {
      tokenVerifier: adminTokenVerifier,
      loggerService: noopLogger,
      unitOfWork,
      eventRepository: {} as EventRepository,
    } as unknown as ServerDependencies;

    const app = createTestApp(deps);

    const res = await app.request("/api/events", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer admin-token",
      },
      body: JSON.stringify({
        name: "Will Fail",
        eventTypeId: TYPE_ID,
        status: "open",
        startsAt: "2026-11-01T00:00:00.000Z",
        endsAt: "2026-11-03T00:00:00.000Z",
      }),
    });

    expect(res.status).toBe(500);
    expect(eventCreatedInTx).toBe(true);
    expect(txRolledBack).toBe(true);
  });

  test("public statistics endpoint uses event-owned categories created during creation flow", async () => {
    const { deps, categories } = setupInMemoryEnv();
    const app = createTestApp(deps);

    // Create event via API
    const createRes = await app.request("/api/events", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer admin-token",
      },
      body: JSON.stringify({
        name: "Public Stats Event",
        eventTypeId: TYPE_ID,
        status: "open",
        startsAt: "2026-11-01T00:00:00.000Z",
        endsAt: "2026-11-03T00:00:00.000Z",
      }),
    });
    expect(createRes.status).toBe(201);
    const { event } = (await createRes.json()) as { event: Event };

    // Modify the template category name — event-owned category must remain distinct
    templateCategories[0]!.name = "Modified Template Name";

    // Query statistics (public endpoint - no auth required)
    const statsRes = await app.request(`/api/events/${event.id}/statistics`);
    expect(statsRes.status).toBe(200);
    const { statistics } = (await statsRes.json()) as {
      statistics: {
        event: { name: string };
        categories: Array<{ name: string }>;
      };
    };

    expect(statistics.categories).toHaveLength(1);
    expect(statistics.categories[0]!.name).toBe("Информатика"); // original copied name, not modified template
  });

  test("GET /api/events returns 401 when unauthenticated", async () => {
    const { deps } = setupInMemoryEnv();
    const app = createTestApp(deps);

    const res = await app.request("/api/events");
    expect(res.status).toBe(401);
  });

  test("GET /api/events/:id returns 401 when unauthenticated", async () => {
    const { deps } = setupInMemoryEnv();
    const app = createTestApp(deps);

    const res = await app.request("/api/events/00000000-0000-0000-0000-000000000001");
    expect(res.status).toBe(401);
  });

  test("GET /api/events/:eventId/categories returns 401 when unauthenticated", async () => {
    const { deps } = setupInMemoryEnv();
    const app = createTestApp(deps);

    const res = await app.request("/api/events/00000000-0000-0000-0000-000000000001/categories");
    expect(res.status).toBe(401);
  });

  test("GET /api/events/:id returns 400 for invalid UUID", async () => {
    const { deps } = setupInMemoryEnv();
    const app = createTestApp(deps);

    const res = await app.request("/api/events/not-a-valid-id", {
      headers: { Authorization: "Bearer admin-token" },
    });
    expect(res.status).toBe(400);
    const body = (await res.json()) as { message: string };
    expect(body.message).toBe("Invalid route parameters");
  });

  test("GET /api/events/:eventId/categories returns 400 for invalid UUID", async () => {
    const { deps } = setupInMemoryEnv();
    const app = createTestApp(deps);

    const res = await app.request("/api/events/not-a-valid-id/categories", {
      headers: { Authorization: "Bearer admin-token" },
    });
    expect(res.status).toBe(400);
    const body = (await res.json()) as { message: string };
    expect(body.message).toBe("Invalid route parameters");
  });
});
