import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { Hono } from "hono";
import type { ServerDependencies } from "../../src/bootstrap/create-server-dependencies";
import {
  isDomainError,
  type Category,
  type Event,
  type EventType,
  type LoggerService,
  type Principal,
  type School,
  type Subcategory,
  type TokenVerifier,
  type TransportOptionGroup,
} from "../../src/core";
import {
  createAuthentication,
  createAuthGate,
} from "../../src/http/middleware/auth-middleware";
import { requestContextMiddleware } from "../../src/http/middleware/request-context-middleware";
import { categoryRoutes } from "../../src/http/routes/category-routes";
import { eventRoutes } from "../../src/http/routes/event-routes";
import { eventStatisticsRoutes } from "../../src/http/routes/event-statistics-routes";
import { eventTypeRoutes } from "../../src/http/routes/event-type-routes";
import { healthRoutes } from "../../src/http/routes/health-routes";
import { invoiceRoutes } from "../../src/http/routes/invoice-routes";
import { schoolRoutes } from "../../src/http/routes/school-routes";
import { transportOptionRoutes } from "../../src/http/routes/transport-option-routes";
import type { AppEnv } from "../../src/http/types";

const noopLogger: LoggerService = {
  debug: () => {},
  info: () => {},
  warn: () => {},
  error: () => {},
};

const EVENT_ID = "11111111-1111-4111-8111-111111111111";
const TYPE_ID = "22222222-2222-4222-8222-222222222222";
const CAT_ID = "33333333-3333-4333-8333-333333333333";

const tokenVerifier: TokenVerifier = {
  async verify(token: string): Promise<Principal> {
    if (token === "participant-token") {
      return { type: "user", subject: "user-1", scopes: [] };
    }
    if (token === "admin-token") {
      return { type: "user", subject: "admin-1", scopes: ["events:admin", "system:admin"] };
    }
    if (token === "service-token") {
      return {
        type: "service",
        subject: "svc-1",
        scopes: ["events:admin", "system:admin"],
        clientId: "svc-app",
      };
    }
    throw new Error("Invalid token");
  },
};

function buildTestApp() {
  const mockEvent: Event = {
    id: EVENT_ID,
    name: "Open Event",
    shortName: "Open",
    slug: "open-event",
    eventTypeId: TYPE_ID,
    status: "open",
    startsAt: new Date("2026-11-01T00:00:00.000Z"),
    endsAt: new Date("2026-11-03T00:00:00.000Z"),
    registrationOpensAt: null,
    registrationClosesAt: null,
    currentPhaseId: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  const mockEventType: EventType = {
    id: TYPE_ID,
    name: "Competition",
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  const mockCategory: Category = {
    id: CAT_ID,
    eventId: EVENT_ID,
    eventTypeId: null,
    name: "Algorithms",
    slug: "algorithms",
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

  const mockSubcategory: Subcategory = {
    id: "00000000-0000-0000-0000-000000000004",
    categoryId: CAT_ID,
    name: "Senior",
    minGrade: 11,
    maxGrade: 12,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  const mockSchool: School = {
    id: "00000000-0000-0000-0000-000000000005",
    instid: 2206409,
    eik: null,
    fullName: "High School of Mathematics",
    shortName: "SMG",
    region: "София-град",
    settlement: "София",
    ownership: "state",
    operationStatus: "active",
    type: "профилирана гимназия",
    registeredAddress: null,
    activityAddress: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  const mockTransportGroup: TransportOptionGroup = {
    id: "00000000-0000-0000-0000-000000000006",
    eventId: EVENT_ID,
    transportationType: "organized_sofia",
    label: "Line A",
    required: false,
    sortOrder: 1,
    choices: [],
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  const dependencies = {
    loggerService: noopLogger,
    tokenVerifier,
    eventRepository: {
      getAll: async () => [mockEvent],
      get: async (id: string) => (id === EVENT_ID ? mockEvent : null),
      findBySlug: async (slug: string) =>
        slug === mockEvent.slug ? mockEvent : null,
    },
    eventTypeRepository: {
      getAll: async () => [mockEventType],
      get: async (id: string) => (id === TYPE_ID ? mockEventType : null),
    },
    categoryRepository: {
      listByEvent: async () => [mockCategory],
      listByEventType: async () => [mockCategory],
      get: async (id: string) => (id === CAT_ID ? mockCategory : null),
    },
    subcategoryRepository: {
      listByCategory: async () => [mockSubcategory],
    },
    criterionRepository: {
      getAll: async () => [],
    },
    categoryLabelRepository: {
      listByCategory: async () => [],
      listByCategories: async () => [],
    },
    schoolRepository: {
      searchSchools: async () => [mockSchool],
      listCities: async () => [{ settlement: "София", region: "София-град" }],
    },
    transportOptionGroupRepository: {
      listByEvent: async () => [mockTransportGroup],
    },
    registrationRepository: {
      listByEvent: async () => [],
    },
    participantDirectory: {
      findById: async () => null,
      ensureAllIds: async () => {},
    },
    unitOfWork: {
      run: async (work: any) => work({}),
    },
  } as unknown as ServerDependencies;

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
    .route("/", healthRoutes())
    .route("/", invoiceRoutes())
    .route("/", eventTypeRoutes(dependencies))
    .route("/", eventRoutes(dependencies))
    .route("/", eventStatisticsRoutes(dependencies))
    .route("/", transportOptionRoutes(dependencies))
    .route("/", categoryRoutes(dependencies))
    .route("/", schoolRoutes(dependencies));

  return new Hono<AppEnv>().route("/api", api);
}

const bearer = (token: string) => ({
  headers: { Authorization: `Bearer ${token}` },
});

describe("Public route restrictions & access tiers", () => {
  const app = buildTestApp();
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("vat")) {
        return new Response(JSON.stringify({ isValid: true }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      if (url.includes("Deeds")) {
        return new Response(
          JSON.stringify({
            sections: [
              {
                subDeeds: [
                  {
                    fields: [
                      {
                        nameCode: "CR_F_2_L",
                        htmlData:
                          '<div class="field-text">Тестова Компания ООД</div>',
                      },
                      {
                        nameCode: "CR_F_5_L",
                        htmlData:
                          '<div class="field-text">Област: София-град, Населено място: гр. София, бул. България 1</div>',
                      },
                      {
                        nameCode: "CR_F_7_L",
                        htmlData: '<div class="field-text">Иван Иванов</div>',
                      },
                    ],
                  },
                ],
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      return new Response("Not Found", { status: 404 });
    }) as typeof fetch;
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  describe("Negative tests: Anonymous callers rejected with 401 Unauthorized", () => {
    test("GET /api/events returns 401 without token", async () => {
      const res = await app.request("/api/events");
      expect(res.status).toBe(401);
    });

    test("GET /api/invoice/company-details/:companyEik returns 401 without token", async () => {
      const res = await app.request("/api/invoice/company-details/123456789");
      expect(res.status).toBe(401);
    });

    test("GET /api/event-types returns 401 without token", async () => {
      const res = await app.request("/api/event-types");
      expect(res.status).toBe(401);
    });

    test("GET /api/event-types/:typeId/categories returns 401 without token", async () => {
      const res = await app.request(`/api/event-types/${TYPE_ID}/categories`);
      expect(res.status).toBe(401);
    });

    test("GET /api/schools returns 401 without token", async () => {
      const res = await app.request("/api/schools");
      expect(res.status).toBe(401);
    });

    test("GET /api/schools/cities returns 401 without token", async () => {
      const res = await app.request("/api/schools/cities");
      expect(res.status).toBe(401);
    });

    test("GET /api/events/:id returns 401 without token", async () => {
      const res = await app.request(`/api/events/${EVENT_ID}`);
      expect(res.status).toBe(401);
    });

    test("GET /api/events/:id/categories returns 401 without token", async () => {
      const res = await app.request(`/api/events/${EVENT_ID}/categories`);
      expect(res.status).toBe(401);
    });

    test("GET /api/events/:id/transport-options returns 401 without token", async () => {
      const res = await app.request(
        `/api/events/${EVENT_ID}/transport-options`,
      );
      expect(res.status).toBe(401);
    });

    test("GET /api/categories/:id/subcategories returns 401 without token", async () => {
      const res = await app.request(`/api/categories/${CAT_ID}/subcategories`);
      expect(res.status).toBe(401);
    });
  });

  describe("Negative tests: Scope & principal type enforcement (403 Forbidden)", () => {
    test("GET /api/event-types returns 403 for participant without system:admin", async () => {
      const res = await app.request("/api/event-types", bearer("participant-token"));
      expect(res.status).toBe(403);
    });

    test("GET /api/event-types/:typeId/categories returns 403 for participant without system:admin", async () => {
      const res = await app.request(
        `/api/event-types/${TYPE_ID}/categories`,
        bearer("participant-token"),
      );
      expect(res.status).toBe(403);
    });

    test("GET /api/invoice/company-details/:companyEik returns 403 for service principal (requireUser)", async () => {
      const res = await app.request(
        "/api/invoice/company-details/123456789",
        bearer("service-token"),
      );
      expect(res.status).toBe(403);
    });
  });

  describe("Positive tests: Authenticated principal calls (200 OK)", () => {
    test("GET /api/events returns 200 for authenticated participant", async () => {
      const res = await app.request("/api/events", bearer("participant-token"));
      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data).toHaveProperty("events");
    });

    test("GET /api/schools returns 200 for authenticated participant", async () => {
      const res = await app.request("/api/schools", bearer("participant-token"));
      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data).toHaveProperty("schools");
    });

    test("GET /api/schools/cities returns 200 for authenticated participant", async () => {
      const res = await app.request(
        "/api/schools/cities",
        bearer("participant-token"),
      );
      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data).toHaveProperty("cities");
    });

    test("GET /api/events/:id returns 200 for authenticated participant", async () => {
      const res = await app.request(
        `/api/events/${EVENT_ID}`,
        bearer("participant-token"),
      );
      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data).toHaveProperty("event");
    });

    test("GET /api/events/:id/categories returns 200 for authenticated participant", async () => {
      const res = await app.request(
        `/api/events/${EVENT_ID}/categories`,
        bearer("participant-token"),
      );
      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data).toHaveProperty("categories");
    });

    test("GET /api/events/:id/transport-options returns 200 for authenticated participant", async () => {
      const res = await app.request(
        `/api/events/${EVENT_ID}/transport-options`,
        bearer("participant-token"),
      );
      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data).toHaveProperty("transportOptions");
    });

    test("GET /api/categories/:id/subcategories returns 200 for authenticated participant", async () => {
      const res = await app.request(
        `/api/categories/${CAT_ID}/subcategories`,
        bearer("participant-token"),
      );
      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data).toHaveProperty("subcategories");
    });

    test("GET /api/invoice/company-details/:companyEik returns 200 for authenticated user principal", async () => {
      const res = await app.request(
        "/api/invoice/company-details/123456789",
        bearer("participant-token"),
      );
      expect(res.status).toBe(200);
      const data = (await res.json()) as { eik: string; name: string };
      expect(data.eik).toBe("123456789");
      expect(data.name).toBe("Тестова Компания ООД");
    });

    test("GET /api/event-types returns 200 for admin with system:admin", async () => {
      const res = await app.request("/api/event-types", bearer("admin-token"));
      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data).toHaveProperty("eventTypes");
    });

    test("GET /api/event-types/:typeId/categories returns 200 for admin with system:admin", async () => {
      const res = await app.request(
        `/api/event-types/${TYPE_ID}/categories`,
        bearer("admin-token"),
      );
      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data).toHaveProperty("categories");
    });
  });

  describe("Public routes and statistics exemption (no token required)", () => {
    test("GET /api/health returns 200 anonymously", async () => {
      const res = await app.request("/api/health");
      expect(res.status).toBe(200);
    });

    test("GET /api/events/:idOrSlug/statistics returns 200 anonymously", async () => {
      const res = await app.request(`/api/events/${EVENT_ID}/statistics`);
      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data).toHaveProperty("statistics");
    });

    test("OPTIONS /api/events/:idOrSlug/statistics returns 204 or 200 anonymously (CORS preflight)", async () => {
      const res = await app.request(`/api/events/${EVENT_ID}/statistics`, {
        method: "OPTIONS",
        headers: {
          Origin: "https://contest.example.com",
          "Access-Control-Request-Method": "GET",
        },
      });
      expect([200, 204]).toContain(res.status);
    });
  });
});
