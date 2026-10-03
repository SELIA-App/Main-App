import { describe, expect, test } from "bun:test";
import { Hono } from "hono";
import type { ServerDependencies } from "../../src/bootstrap/create-server-dependencies";
import {
  isDomainError,
  type LoggerService,
  type School,
  type SchoolRepository,
  type SchoolType,
  type SchoolTypeRepository,
  type TokenVerifier,
} from "../../src/core";
import {
  createAuthentication,
  createAuthGate,
} from "../../src/http/middleware/auth-middleware";
import { requestContextMiddleware } from "../../src/http/middleware/request-context-middleware";
import { schoolRoutes } from "../../src/http/routes/school-routes";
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
    scopes: ["manage:events"],
  }),
};

const userTokenVerifier: TokenVerifier = {
  verify: async () => ({
    type: "user",
    subject: "regular-user",
    scopes: [],
  }),
};

const anonTokenVerifier: TokenVerifier = {
  verify: async () => null,
};

function createMockSchoolRepo(initialSchools: School[] = []): SchoolRepository {
  let schools = [...initialSchools];
  return {
    async create(input) {
      const created: School = {
        id: crypto.randomUUID(),
        instid: input.instid,
        fullName: input.fullName,
        shortName: input.shortName ?? null,
        region: input.region,
        settlement: input.settlement,
        ownership: input.ownership,
        operationStatus: input.operationStatus ?? "active",
        typeId: input.typeId,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      schools.push(created);
      return created;
    },
    async get(id) {
      return schools.find((s) => s.id === id) ?? null;
    },
    async update(id, input) {
      const idx = schools.findIndex((s) => s.id === id);
      if (idx === -1) return null;
      schools[idx] = { ...schools[idx], ...input, updatedAt: new Date() };
      return schools[idx];
    },
    async delete(id) {
      schools = schools.filter((s) => s.id !== id);
    },
    async getAll() {
      return schools;
    },
    async findOne(constraints) {
      return (
        schools.find((s) =>
          constraints.every((c) => s[c.field as keyof School] === c.value),
        ) ?? null
      );
    },
    async listByRegion(region) {
      return schools.filter(
        (s) => s.region === region && s.operationStatus === "active",
      );
    },
    async listByCity(city) {
      return schools.filter(
        (s) => s.settlement === city && s.operationStatus === "active",
      );
    },
    async listCities() {
      const byCity = new Map<string, string>();
      for (const s of schools.filter((x) => x.operationStatus === "active")) {
        if (!byCity.has(s.settlement)) {
          byCity.set(s.settlement, s.region);
        }
      }
      return Array.from(byCity, ([settlement, region]) => ({
        settlement,
        region,
      }));
    },
    async searchSchools(filter) {
      let result = [...schools];
      if (filter.region) {
        result = result.filter((s) => s.region === filter.region);
      }
      if (filter.city) {
        result = result.filter((s) => s.settlement === filter.city);
      }
      if (filter.status && filter.status !== "all") {
        result = result.filter((s) => s.operationStatus === filter.status);
      }
      if (filter.search) {
        const q = filter.search.toLowerCase();
        result = result.filter(
          (s) =>
            s.fullName.toLowerCase().includes(q) ||
            (s.shortName && s.shortName.toLowerCase().includes(q)) ||
            s.settlement.toLowerCase().includes(q) ||
            s.region.toLowerCase().includes(q),
        );
      }
      return result;
    },
  };
}

function createMockSchoolTypeRepo(types: SchoolType[]): SchoolTypeRepository {
  return {
    async get(id) {
      return types.find((t) => t.id === id) ?? null;
    },
    async getAll() {
      return types;
    },
    async findByName(name) {
      return types.find((t) => t.name === name) ?? null;
    },
    async create(input) {
      const t: SchoolType = {
        id: crypto.randomUUID(),
        name: input.name,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      types.push(t);
      return t;
    },
    async update(id, input) {
      const idx = types.findIndex((t) => t.id === id);
      if (idx === -1) return null;
      types[idx] = { ...types[idx], ...input, updatedAt: new Date() };
      return types[idx];
    },
    async delete(id) {
      // not needed
    },
    async findOne() {
      return types[0] ?? null;
    },
  };
}

function createTestApp(
  tokenVerifier: TokenVerifier,
  schoolRepo: SchoolRepository,
  schoolTypeRepo: SchoolTypeRepository,
) {
  const deps = {
    schoolRepository: schoolRepo,
    schoolTypeRepository: schoolTypeRepo,
    unitOfWork: {
      run: (fn: (scope: unknown) => unknown) =>
        fn({
          schoolRepository: schoolRepo,
          schoolTypeRepository: schoolTypeRepo,
        }),
    },
    tokenVerifier,
    loggerService: noopLogger,
  } as unknown as ServerDependencies;

  const app = new Hono<AppEnv>()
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
    .route("/", schoolRoutes(deps));

  return app;
}

describe("School HTTP routes", () => {
  const dummyType: SchoolType = {
    id: "a1111111-1111-4111-a111-111111111111",
    name: "Математическа гимназия",
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  const initialSchools: School[] = [
    {
      id: "b1111111-1111-4111-a111-111111111111",
      instid: 2206409,
      fullName: "Софийска математическа гимназия",
      shortName: "СМГ",
      region: "София-град",
      settlement: "София",
      ownership: "state",
      operationStatus: "active",
      typeId: dummyType.id,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
    {
      id: "c1111111-1111-4111-a111-111111111111",
      instid: 300100,
      fullName: "Закрито училище Варна",
      shortName: "ЗУВ",
      region: "Варна",
      settlement: "Варна",
      ownership: "municipal",
      operationStatus: "inactive",
      typeId: dummyType.id,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
  ];

  test("GET /schools returns 401 for anonymous caller", async () => {
    const schoolRepo = createMockSchoolRepo(initialSchools);
    const schoolTypeRepo = createMockSchoolTypeRepo([dummyType]);
    const app = createTestApp(anonTokenVerifier, schoolRepo, schoolTypeRepo);

    const res = await app.request("/schools");
    expect(res.status).toBe(401);
  });

  test("GET /schools/cities returns 401 for anonymous caller", async () => {
    const schoolRepo = createMockSchoolRepo(initialSchools);
    const schoolTypeRepo = createMockSchoolTypeRepo([dummyType]);
    const app = createTestApp(anonTokenVerifier, schoolRepo, schoolTypeRepo);

    const res = await app.request("/schools/cities");
    expect(res.status).toBe(401);
  });

  test("GET /schools/cities returns 200 for authenticated caller", async () => {
    const schoolRepo = createMockSchoolRepo(initialSchools);
    const schoolTypeRepo = createMockSchoolTypeRepo([dummyType]);
    const app = createTestApp(userTokenVerifier, schoolRepo, schoolTypeRepo);

    const res = await app.request("/schools/cities", {
      headers: { Authorization: "Bearer user-token" },
    });
    expect(res.status).toBe(200);
    const json = (await res.json()) as {
      cities: Array<{ settlement: string; region: string }>;
    };
    expect(json.cities).toHaveLength(1);
    expect(json.cities[0].settlement).toBe("София");
  });

  test("GET /schools filters active by default and supports search and status=all", async () => {
    const schoolRepo = createMockSchoolRepo(initialSchools);
    const schoolTypeRepo = createMockSchoolTypeRepo([dummyType]);
    const app = createTestApp(userTokenVerifier, schoolRepo, schoolTypeRepo);
    const authHeaders = { Authorization: "Bearer user-token" };

    // Default: active only
    const resDefault = await app.request("/schools", { headers: authHeaders });
    expect(resDefault.status).toBe(200);
    const jsonDefault = (await resDefault.json()) as { schools: School[] };
    expect(jsonDefault.schools).toHaveLength(1);
    expect(jsonDefault.schools[0].shortName).toBe("СМГ");

    // All status
    const resAll = await app.request("/schools?status=all", {
      headers: authHeaders,
    });
    expect(resAll.status).toBe(200);
    const jsonAll = (await resAll.json()) as { schools: School[] };
    expect(jsonAll.schools).toHaveLength(2);

    // Search query
    const resSearch = await app.request("/schools?status=all&search=СМГ", {
      headers: authHeaders,
    });
    expect(resSearch.status).toBe(200);
    const jsonSearch = (await resSearch.json()) as { schools: School[] };
    expect(jsonSearch.schools).toHaveLength(1);
    expect(jsonSearch.schools[0].fullName).toBe(
      "Софийска математическа гимназия",
    );
  });

  test("GET /schools/types returns list of school types", async () => {
    const schoolRepo = createMockSchoolRepo(initialSchools);
    const schoolTypeRepo = createMockSchoolTypeRepo([dummyType]);
    const app = createTestApp(adminTokenVerifier, schoolRepo, schoolTypeRepo);

    const res = await app.request("/schools/types", {
      headers: { Authorization: "Bearer admin-token" },
    });
    expect(res.status).toBe(200);
    const json = (await res.json()) as { types: SchoolType[] };
    expect(json.types).toHaveLength(1);
    expect(json.types[0].name).toBe("Математическа гимназия");
  });

  test("GET /schools/types rejects anonymous callers", async () => {
    const schoolRepo = createMockSchoolRepo(initialSchools);
    const schoolTypeRepo = createMockSchoolTypeRepo([dummyType]);
    const app = createTestApp(anonTokenVerifier, schoolRepo, schoolTypeRepo);

    const res = await app.request("/schools/types");

    expect(res.status).toBe(401);
  });

  test("POST /schools requires manage:events scope and creates school", async () => {
    const schoolRepo = createMockSchoolRepo(initialSchools);
    const schoolTypeRepo = createMockSchoolTypeRepo([dummyType]);
    const app = createTestApp(adminTokenVerifier, schoolRepo, schoolTypeRepo);

    const payload = {
      instid: 300120,
      fullName: "Първа езикова гимназия",
      shortName: "1 ЕГ",
      region: "Варна",
      settlement: "Варна",
      ownership: "state",
      typeId: dummyType.id,
    };

    const res = await app.request("/schools", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer admin-token",
      },
      body: JSON.stringify(payload),
    });

    expect(res.status).toBe(201);
    const json = (await res.json()) as { school: School };
    expect(json.school.instid).toBe(300120);
    expect(json.school.fullName).toBe("Първа езикова гимназия");
    expect(json.school.shortName).toBe("1 ЕГ");
    expect(json.school.operationStatus).toBe("active");
  });

  test("POST /schools returns a client error for an unknown school type", async () => {
    const schoolRepo = createMockSchoolRepo(initialSchools);
    const schoolTypeRepo = createMockSchoolTypeRepo([dummyType]);
    const app = createTestApp(adminTokenVerifier, schoolRepo, schoolTypeRepo);

    const res = await app.request("/schools", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer admin-token",
      },
      body: JSON.stringify({
        instid: 999999,
        fullName: "Училище с невалиден тип",
        region: "София-град",
        settlement: "София",
        ownership: "municipal",
        typeId: crypto.randomUUID(),
      }),
    });

    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({
      message: "The selected school type does not exist",
    });
  });

  test("PATCH /schools/:id updates school shortName and status", async () => {
    const schoolRepo = createMockSchoolRepo(initialSchools);
    const schoolTypeRepo = createMockSchoolTypeRepo([dummyType]);
    const app = createTestApp(adminTokenVerifier, schoolRepo, schoolTypeRepo);

    const res = await app.request(`/schools/${initialSchools[0].id}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer admin-token",
      },
      body: JSON.stringify({
        shortName: "СМГ Паисий",
        operationStatus: "inactive",
      }),
    });

    expect(res.status).toBe(200);
    const json = (await res.json()) as { school: School };
    expect(json.school.shortName).toBe("СМГ Паисий");
    expect(json.school.operationStatus).toBe("inactive");
  });

  test("POST /schools rejects a missing instid", async () => {
    const schoolRepo = createMockSchoolRepo(initialSchools);
    const schoolTypeRepo = createMockSchoolTypeRepo([dummyType]);
    const app = createTestApp(adminTokenVerifier, schoolRepo, schoolTypeRepo);

    const res = await app.request("/schools", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer admin-token",
      },
      body: JSON.stringify({
        fullName: "Училище без код",
        region: "София-град",
        settlement: "София",
        ownership: "municipal",
        typeId: dummyType.id,
      }),
    });

    expect(res.status).toBe(400);
  });

  test("POST /schools returns 409 for an instid already in use", async () => {
    const schoolRepo = createMockSchoolRepo(initialSchools);
    const schoolTypeRepo = createMockSchoolTypeRepo([dummyType]);
    const app = createTestApp(adminTokenVerifier, schoolRepo, schoolTypeRepo);

    const res = await app.request("/schools", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer admin-token",
      },
      body: JSON.stringify({
        instid: initialSchools[0].instid,
        fullName: "Дублирано училище",
        region: "София-град",
        settlement: "София",
        ownership: "municipal",
        typeId: dummyType.id,
      }),
    });

    expect(res.status).toBe(409);
  });

  test("PATCH /schools/:id updates instid and rejects one already in use", async () => {
    const schoolRepo = createMockSchoolRepo(initialSchools);
    const schoolTypeRepo = createMockSchoolTypeRepo([dummyType]);
    const app = createTestApp(adminTokenVerifier, schoolRepo, schoolTypeRepo);
    const patch = (instid: number) =>
      app.request(`/schools/${initialSchools[0].id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer admin-token",
        },
        body: JSON.stringify({ instid }),
      });

    const conflict = await patch(initialSchools[1].instid as number);
    expect(conflict.status).toBe(409);

    const unchanged = await patch(initialSchools[0].instid as number);
    expect(unchanged.status).toBe(200);

    const res = await patch(2206410);
    expect(res.status).toBe(200);
    const json = (await res.json()) as { school: School };
    expect(json.school.instid).toBe(2206410);
  });
});
