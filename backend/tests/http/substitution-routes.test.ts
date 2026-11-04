import { describe, expect, test } from "bun:test";
import { Hono } from "hono";
import type { ServerDependencies } from "../../src/bootstrap/create-server-dependencies";
import { isDomainError } from "../../src/core";
import { accommodationOpsRoutes } from "../../src/http/routes/accommodation-ops-routes";
import type { AppEnv } from "../../src/http/types";

const EVENT_ID = "11111111-1111-4111-8111-111111111111";
const REGISTRATION_ID = "22222222-2222-4222-8222-222222222222";
const BUS_ID = "44444444-4444-4444-8444-444444444444";

function setup(scopes: string[]) {
  const dependencies = {
    participantDirectory: {
      lookupByExactIdentifier: async () => null,
      findById: async () => null,
    },
    participantRepository: { findByCode: async () => null },
    registrationRepository: {
      get: async () => null,
      findBySubjectAndEvent: async () => null,
      findAdminCancelledBySubjectAndEvent: async () => null,
    },
    busRepository: { listByEvent: async () => [] },
    busAssignmentRepository: { findByRegistration: async () => null },
    eventTeamRepository: { listByEvent: async () => [] },
    loggerService: { debug() {}, info() {}, warn() {}, error() {} },
  } as unknown as ServerDependencies;
  return new Hono<AppEnv>()
    .use("*", async (c, next) => {
      c.set("principal", { type: "user", subject: "staff", scopes });
      return next();
    })
    .onError((error, c) =>
      isDomainError(error)
        ? c.json({ message: error.message }, error.status)
        : c.json({ message: String(error) }, 500),
    )
    .route("", accommodationOpsRoutes(dependencies));
}

const post = (app: Hono<AppEnv>, path: string, body: unknown) =>
  app.request(path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });

const newcomer = {
  email: "new@example.com",
  phone: "0888123456",
  givenName: "Иван",
  familyName: "Иванов",
};

describe("POST /events/:eventId/substitution/lookup", () => {
  test("is open to whoever substitutes, escorts included", async () => {
    for (const scope of [
      "logistics:boarding",
      "logistics:admin",
      "accommodation:arrivals",
      "accommodation:admin",
      "events:admin",
    ]) {
      const response = await post(
        setup([scope]),
        `/events/${EVENT_ID}/substitution/lookup`,
        { query: "new@example.com" },
      );
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ found: false });
    }
    for (const scope of ["accommodation:rooms", "scoring:jury"]) {
      const response = await post(
        setup([scope]),
        `/events/${EVENT_ID}/substitution/lookup`,
        { query: "new@example.com" },
      );
      expect(response.status).toBe(403);
    }
  });
});

describe("POST /events/:eventId/participants/:registrationId/substitute", () => {
  const path = `/events/${EVENT_ID}/participants/${REGISTRATION_ID}/substitute`;

  test("at the Registry only those who mark arrivals", async () => {
    for (const scope of ["logistics:boarding", "logistics:admin"]) {
      const response = await post(setup([scope]), path, {
        at: "registry",
        newcomer,
        completion: {
          middleName: "Петров",
          birthdate: "2010-05-15",
          gender: "male",
          categoryId: BUS_ID,
          grade: 10,
          tshirtSize: "m",
          tshirtGender: "male",
          parentName: "Георги Иванов",
          parentPhoneNumber: "0888222222",
          guardianType: "parent",
        },
      });
      expect(response.status).toBe(403);
    }
  });

  test("on the coach the coach is required; at the Registry the completion", async () => {
    const app = setup(["events:admin"]);
    expect((await post(app, path, { at: "coach", newcomer })).status).toBe(400);
    expect((await post(app, path, { at: "registry", newcomer })).status).toBe(400);
    expect(
      (await post(app, path, { at: "coach", expectedBusId: BUS_ID, newcomer })).status,
    ).toBe(404);
  });
});
