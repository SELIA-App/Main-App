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
    scopes: ["events:admin", "events:delete"],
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
      isGroup: false,
      maxGroupSize: null,
      groupFormingDeadline: null,
      additionalOnly: false,
      hiddenFromPublic: false,
      allowedRoles: null,
      requiresCategoryId: null,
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
          isGroup: false,
          maxGroupSize: null,
          groupFormingDeadline: null,
          additionalOnly: false,
          hiddenFromPublic: false,
          allowedRoles: null,
          requiresCategoryId: null,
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

    const criterionRepository = {
      getAll: async () => [],
      listByEventCategory: async () => [],
    };
    const categoryLabelRepository = {
      listByCategory: async () => [],
      listByCategories: async () => [],
      create: async () => ({}),
    };

    const unitOfWork: UnitOfWork = {
      run: async <T>(work: (scope: any) => Promise<T>) => {
        const scope = {
          eventRepository,
          eventTypeRepository,
          categoryRepository,
          subcategoryRepository,
          criterionRepository,
          categoryLabelRepository,
          eventHotelRepository: { listByEvent: async () => [] },
          roomRepository: { listByEventHotels: async () => [] }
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
      criterionRepository,
      categoryLabelRepository,
      registrationRepository: { listByEvent: async () => [] },
      schoolRepository: { listByIds: async () => [] },
      participantDirectory: { getProfiles: async () => new Map(), ensureAllIds: async () => {} }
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
        shortName: "SELIA",
        slug: "selia-it-2026",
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

  test("POST /api/events refuses to copy hotels without accommodation:admin", async () => {
    const { deps, events } = setupInMemoryEnv();
    // adminTokenVerifier holds events:admin but not accommodation:admin.
    const app = createTestApp(deps);

    const res = await app.request("/api/events", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer admin-token",
      },
      body: JSON.stringify({
        name: "SELIA IT 2027",
        shortName: "SELIA",
        slug: "selia-it-2027",
        eventTypeId: TYPE_ID,
        startsAt: "2027-11-01T00:00:00.000Z",
        endsAt: "2027-11-03T00:00:00.000Z",
        copyHotelsFromEventId: "8f2b1c0e-0000-4000-8000-000000000000",
      }),
    });

    expect(res.status).toBe(403);
    expect(events).toHaveLength(0);
  });

  test("PATCH /api/events/:id ignores eventTypeId and cannot alter event type", async () => {
    const { deps, events } = setupInMemoryEnv();
    const eventOrigId = crypto.randomUUID();
    events.push({
      id: eventOrigId,
      name: "Original Name",
      shortName: "Original",
      slug: "original-name",
      eventTypeId: TYPE_ID,
      status: "open",
      startsAt: new Date("2026-11-01T00:00:00.000Z"),
      endsAt: new Date("2026-11-03T00:00:00.000Z"),
      registrationOpensAt: null,
      registrationClosesAt: null,
      currentPhaseId: null,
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
    // Renaming keeps the slug
    expect(body.event.slug).toBe("original-name");
    // eventTypeId remains original and was NOT altered
    expect(body.event.eventTypeId).toBe(TYPE_ID);
    expect(events[0]!.eventTypeId).toBe(TYPE_ID);
  });

  test("POST /api/events validates the slug and refuses one already in use", async () => {
    const { deps, events } = setupInMemoryEnv();
    const app = createTestApp(deps);
    const post = (slug: string) =>
      app.request("/api/events", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer admin-token",
        },
        body: JSON.stringify({
          name: "SELIA IT 2026",
          shortName: "SELIA",
          slug,
          startsAt: "2026-11-01T00:00:00.000Z",
          endsAt: "2026-11-03T00:00:00.000Z",
        }),
      });

    expect((await post("2026 Информатика")).status).toBe(400);
    expect((await post("2026-informatika")).status).toBe(201);
    expect((await post("2026-informatika")).status).toBe(409);
    expect(events).toHaveLength(1);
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
        shortName: "SELIA",
        slug: "will-fail",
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
    const { deps } = setupInMemoryEnv();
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
        shortName: "SELIA",
        slug: "public-stats-event",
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

    // Query statistics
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

  test("GET /api/events/:id finds the event by UUID or slug, 401 for an anonymous caller, 404 for an unknown slug", async () => {
    const { deps, events } = setupInMemoryEnv();
    const eventId = crypto.randomUUID();
    events.push({
      id: eventId,
      name: "Закрито събитие",
      shortName: "Закрито",
      slug: "2026-closed",
      eventTypeId: TYPE_ID,
      status: "closed",
      startsAt: null,
      endsAt: null,
      registrationOpensAt: null,
      registrationClosesAt: null,
      currentPhaseId: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    const app = createTestApp(deps);
    const auth = { headers: { Authorization: "Bearer admin-token" } };

    const anonRes = await app.request("/api/events/2026-closed");
    expect(anonRes.status).toBe(401);

    const bySlug = await app.request("/api/events/2026-closed", auth);
    expect(bySlug.status).toBe(200);
    expect(((await bySlug.json()) as { event: Event }).event.id).toBe(eventId);

    const byId = await app.request(`/api/events/${eventId}`, auth);
    expect(byId.status).toBe(200);
    expect(((await byId.json()) as { event: Event }).event.slug).toBe("2026-closed");

    const unknown = await app.request("/api/events/no-such-event", auth);
    expect(unknown.status).toBe(404);
  });

  test("GET /api/events/:id gives a participant only an open event", async () => {
    const { deps, events } = setupInMemoryEnv();
    const base = {
      shortName: "Събитие",
      eventTypeId: TYPE_ID,
      startsAt: null,
      endsAt: null,
      registrationOpensAt: null,
      registrationClosesAt: null,
      currentPhaseId: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    for (const status of ["open", "closed", "draft"] as const) {
      events.push({ ...base, id: crypto.randomUUID(), name: status, slug: `e-${status}`, status });
    }
    const participantDeps = {
      ...deps,
      tokenVerifier: {
        verify: async () => ({ type: "user", subject: "participant", scopes: [] }),
      } as TokenVerifier,
    };
    const app = createTestApp(participantDeps);
    const auth = { headers: { Authorization: "Bearer participant-token" } };

    expect((await app.request("/api/events/e-open", auth)).status).toBe(200);
    expect((await app.request("/api/events/e-closed", auth)).status).toBe(404);
    expect((await app.request("/api/events/e-draft", auth)).status).toBe(404);
    const closedId = events.find((e) => e.slug === "e-closed")!.id;
    expect((await app.request(`/api/events/${closedId}`, auth)).status).toBe(404);
  });

  test("GET /api/events/:eventId/categories returns 401 for anonymous caller and 400 for invalid UUID when authenticated", async () => {
    const { deps } = setupInMemoryEnv();
    const app = createTestApp(deps);

    const anonRes = await app.request("/api/events/not-a-valid-id/categories");
    expect(anonRes.status).toBe(401);

    const res = await app.request("/api/events/not-a-valid-id/categories", {
      headers: { Authorization: "Bearer admin-token" },
    });
    expect(res.status).toBe(400);
    const body = (await res.json()) as { message: string };
    expect(body.message).toBe("Невалиден адрес на заявката");
  });
});
