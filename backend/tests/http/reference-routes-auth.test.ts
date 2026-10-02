import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { Hono } from "hono";
import type { ServerDependencies } from "../../src/bootstrap/create-server-dependencies";
import {
  isDomainError,
  type Category,
  type CategoryRepository,
  type EventType,
  type EventTypeRepository,
  type LoggerService,
  type Subcategory,
  type SubcategoryRepository,
  type TokenVerifier,
  type TransportOptionGroup,
  type TransportOptionGroupRepository,
} from "../../src/core";
import {
  createAuthentication,
  createAuthGate,
} from "../../src/http/middleware/auth-middleware";
import { requestContextMiddleware } from "../../src/http/middleware/request-context-middleware";
import { categoryRoutes } from "../../src/http/routes/category-routes";
import { eventTypeRoutes } from "../../src/http/routes/event-type-routes";
import { invoiceRoutes } from "../../src/http/routes/invoice-routes";
import { transportOptionRoutes } from "../../src/http/routes/transport-option-routes";
import type { AppEnv } from "../../src/http/types";

const noopLogger: LoggerService = {
  debug: () => {},
  info: () => {},
  warn: () => {},
  error: () => {},
};

const userTokenVerifier: TokenVerifier = {
  verify: async () => ({
    type: "user",
    subject: "user-1",
    scopes: [],
  }),
};

const anonTokenVerifier: TokenVerifier = {
  verify: async () => null,
};

describe("Authentication coverage for reference data routes", () => {
  const dummyEventType: EventType = {
    id: "11111111-1111-4111-a111-111111111111",
    name: "SELIA IT",
    slug: "selia-it",
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  const dummyCategory: Category = {
    id: "22222222-2222-4222-a222-222222222222",
    eventId: null,
    eventTypeId: dummyEventType.id,
    name: "Информатика",
    slug: "informatika",
    scoreTemplate: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  const dummySubcategory: Subcategory = {
    id: "33333333-3333-4333-a333-333333333333",
    categoryId: dummyCategory.id,
    name: "8–9 клас",
    minGrade: 8,
    maxGrade: 9,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  const dummyTransportOption: TransportOptionGroup = {
    id: "44444444-4444-4444-a444-444444444444",
    eventId: "55555555-5555-4555-a555-555555555555",
    transportationType: "organized_plovdiv",
    label: "Спирка",
    required: false,
    sortOrder: 0,
    choices: ["Централна гара", "Тракия"],
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  const mockEventTypeRepo: EventTypeRepository = {
    async get(id) {
      return id === dummyEventType.id ? dummyEventType : null;
    },
    async getAll() {
      return [dummyEventType];
    },
    async findBySlug(slug) {
      return slug === dummyEventType.slug ? dummyEventType : null;
    },
    async create(input) {
      return { ...dummyEventType, ...input };
    },
    async update(id, input) {
      return id === dummyEventType.id ? { ...dummyEventType, ...input } : null;
    },
    async delete() {},
    async findOne() {
      return dummyEventType;
    },
  };

  const mockCategoryRepo: CategoryRepository = {
    async get(id) {
      return id === dummyCategory.id ? dummyCategory : null;
    },
    async getAll() {
      return [dummyCategory];
    },
    async findBySlug(slug) {
      return slug === dummyCategory.slug ? dummyCategory : null;
    },
    async listByEventType(typeId) {
      return typeId === dummyEventType.id ? [dummyCategory] : [];
    },
    async listByEvent() {
      return [];
    },
    async create(input) {
      return { ...dummyCategory, ...input };
    },
    async update(id, input) {
      return id === dummyCategory.id ? { ...dummyCategory, ...input } : null;
    },
    async delete() {},
    async findOne() {
      return dummyCategory;
    },
  };

  const mockSubcategoryRepo: SubcategoryRepository = {
    async get(id) {
      return id === dummySubcategory.id ? dummySubcategory : null;
    },
    async getAll() {
      return [dummySubcategory];
    },
    async listByCategory(categoryId) {
      return categoryId === dummyCategory.id ? [dummySubcategory] : [];
    },
    async create(input) {
      return { ...dummySubcategory, ...input };
    },
    async update(id, input) {
      return id === dummySubcategory.id
        ? { ...dummySubcategory, ...input }
        : null;
    },
    async delete() {},
    async findOne() {
      return dummySubcategory;
    },
  };

  const mockTransportRepo: TransportOptionGroupRepository = {
    async get(id) {
      return id === dummyTransportOption.id ? dummyTransportOption : null;
    },
    async getAll() {
      return [dummyTransportOption];
    },
    async listByEvent(eventId) {
      return eventId === dummyTransportOption.eventId
        ? [dummyTransportOption]
        : [];
    },
    async create(input) {
      return { ...dummyTransportOption, ...input };
    },
    async update(id, input) {
      return id === dummyTransportOption.id
        ? { ...dummyTransportOption, ...input }
        : null;
    },
    async delete() {},
    async findOne() {
      return dummyTransportOption;
    },
  };

  function createTestApp(tokenVerifier: TokenVerifier) {
    const deps = {
      tokenVerifier,
      loggerService: noopLogger,
      eventTypeRepository: mockEventTypeRepo,
      categoryRepository: mockCategoryRepo,
      subcategoryRepository: mockSubcategoryRepo,
      transportOptionGroupRepository: mockTransportRepo,
    } as unknown as ServerDependencies;

    const api = new Hono<AppEnv>()
      .use("*", requestContextMiddleware)
      .use(
        "*",
        createAuthentication({
          tokenVerifier: deps.tokenVerifier,
          loggerService: deps.loggerService,
        }),
      )
      .use("*", createAuthGate())
      .onError((error, c) => {
        if (isDomainError(error)) {
          return c.json({ message: error.message }, error.status);
        }
        return c.json({ message: "Internal Server Error" }, 500);
      })
      .route("/", invoiceRoutes())
      .route("/", eventTypeRoutes(deps))
      .route("/", categoryRoutes(deps))
      .route("/", transportOptionRoutes(deps));

    return new Hono<AppEnv>().route("/api", api);
  }

  const origFetch = globalThis.fetch;
  beforeEach(() => {
    globalThis.fetch = (async (input: string | URL | Request) => {
      const url = String(input);
      if (url.includes("/vies/rest-api/ms/BG/vat/")) {
        return new Response(JSON.stringify({ isValid: true, userError: null }));
      }
      if (url.includes("/CR/api/Deeds/")) {
        return new Response(
          JSON.stringify({
            sections: [
              {
                subDeeds: [
                  {
                    fields: [
                      {
                        nameCode: "CR_F_2_L",
                        htmlData: '<div class="field-text">Тест ООД</div>',
                      },
                      {
                        nameCode: "CR_F_5_L",
                        htmlData:
                          '<div class="field-text">Населено място: София</div>',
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
        );
      }
      return new Response(JSON.stringify({}), { status: 404 });
    }) as any;
  });

  afterEach(() => {
    globalThis.fetch = origFetch;
  });

  describe("GET /api/invoice/company-details/:companyEik", () => {
    test("rejects anonymous callers with 401", async () => {
      const app = createTestApp(anonTokenVerifier);
      const res = await app.request("/api/invoice/company-details/123456789");
      expect(res.status).toBe(401);
    });

    test("allows authenticated callers with 200", async () => {
      const app = createTestApp(userTokenVerifier);
      const res = await app.request("/api/invoice/company-details/123456789", {
        headers: { Authorization: "Bearer user-token" },
      });
      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json).toEqual({
        eik: "123456789",
        name: "Тест ООД",
        address: "София",
        mol: "Иван Иванов",
        vat: "BG123456789",
      });
    });
  });

  describe("GET /api/event-types", () => {
    test("rejects anonymous callers with 401", async () => {
      const app = createTestApp(anonTokenVerifier);
      const res = await app.request("/api/event-types");
      expect(res.status).toBe(401);
    });

    test("allows authenticated callers with 200", async () => {
      const app = createTestApp(userTokenVerifier);
      const res = await app.request("/api/event-types", {
        headers: { Authorization: "Bearer user-token" },
      });
      expect(res.status).toBe(200);
      const json = (await res.json()) as { eventTypes: EventType[] };
      expect(json.eventTypes).toHaveLength(1);
      expect(json.eventTypes[0].name).toBe("SELIA IT");
    });
  });

  describe("GET /api/event-types/:typeId/categories", () => {
    test("rejects anonymous callers with 401", async () => {
      const app = createTestApp(anonTokenVerifier);
      const res = await app.request(
        `/api/event-types/${dummyEventType.id}/categories`,
      );
      expect(res.status).toBe(401);
    });

    test("allows authenticated callers with 200", async () => {
      const app = createTestApp(userTokenVerifier);
      const res = await app.request(
        `/api/event-types/${dummyEventType.id}/categories`,
        {
          headers: { Authorization: "Bearer user-token" },
        },
      );
      expect(res.status).toBe(200);
      const json = (await res.json()) as { categories: Category[] };
      expect(json.categories).toHaveLength(1);
      expect(json.categories[0].name).toBe("Информатика");
    });
  });

  describe("GET /api/categories/:categoryId/subcategories", () => {
    test("rejects anonymous callers with 401", async () => {
      const app = createTestApp(anonTokenVerifier);
      const res = await app.request(
        `/api/categories/${dummyCategory.id}/subcategories`,
      );
      expect(res.status).toBe(401);
    });

    test("allows authenticated callers with 200", async () => {
      const app = createTestApp(userTokenVerifier);
      const res = await app.request(
        `/api/categories/${dummyCategory.id}/subcategories`,
        {
          headers: { Authorization: "Bearer user-token" },
        },
      );
      expect(res.status).toBe(200);
      const json = (await res.json()) as { subcategories: Subcategory[] };
      expect(json.subcategories).toHaveLength(1);
      expect(json.subcategories[0].name).toBe("8–9 клас");
    });
  });

  describe("GET /api/events/:eventId/transport-options", () => {
    test("rejects anonymous callers with 401", async () => {
      const app = createTestApp(anonTokenVerifier);
      const res = await app.request(
        `/api/events/${dummyTransportOption.eventId}/transport-options`,
      );
      expect(res.status).toBe(401);
    });

    test("allows authenticated callers with 200", async () => {
      const app = createTestApp(userTokenVerifier);
      const res = await app.request(
        `/api/events/${dummyTransportOption.eventId}/transport-options`,
        {
          headers: { Authorization: "Bearer user-token" },
        },
      );
      expect(res.status).toBe(200);
      const json = (await res.json()) as {
        transportOptions: TransportOptionGroup[];
      };
      expect(json.transportOptions).toHaveLength(1);
      expect(json.transportOptions[0].label).toBe("Спирка");
    });
  });
});
