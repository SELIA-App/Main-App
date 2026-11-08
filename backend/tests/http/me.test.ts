import { describe, expect, test } from "bun:test";
import { Hono } from "hono";
import type { ServerDependencies } from "../../src/bootstrap/create-server-dependencies";
import type {
  LoggerService,
  Registration,
  RegistrationRepository,
  TokenVerifier,
} from "../../src/core";
import { createAuthentication } from "../../src/http/middleware/auth-middleware";
import { requestContextMiddleware } from "../../src/http/middleware/request-context-middleware";
import { meRoutes } from "../../src/http/routes/me-routes";
import type { AppEnv } from "../../src/http/types";
import { withMainParticipation } from "../support/participations";

const noopLogger: LoggerService = {
  debug: () => {},
  info: () => {},
  warn: () => {},
  error: () => {},
};

const userTokenVerifier: TokenVerifier = {
  verify: async (token: string) => {
    if (token === "valid-user") {
      return {
        type: "user",
        subject: "user-123",
        scopes: [],
      };
    }
    // Real verifiers throw on an invalid token; the request then stays anonymous.
    throw new Error("unauthorized");
  },
};

function createMockRegistrationRepo(
  registrations: Registration[] = [],
): Partial<RegistrationRepository> {
  return {
    listBySubject: async (logtoSubject: string) => {
      return registrations.filter((r) => r.logtoSubject === logtoSubject);
    },
  };
}

function createTestApp(
  registrations: Registration[] = [],
  arrivedRegistrationIds: string[] = [],
) {
  const dependencies = {
    loggerService: noopLogger,
    tokenVerifier: userTokenVerifier,
    registrationRepository: createMockRegistrationRepo(registrations),
    participantLogisticsRepository: {
      findByRegistration: async (registrationId: string) =>
        arrivedRegistrationIds.includes(registrationId)
          ? { registrationId, arrivedAt: new Date("2026-09-20T08:00:00Z") }
          : null,
    },
    serviceHost: {
      getParticipantDirectory: () => ({}),
      getAccountCenterDirectory: () => ({}),
    },
  } as unknown as ServerDependencies;

  const app = new Hono<AppEnv>()
    .use("*", requestContextMiddleware)
    .use(
      "*",
      createAuthentication({
        tokenVerifier: dependencies.tokenVerifier,
        loggerService: dependencies.loggerService,
      }),
    )
    .route("", meRoutes(dependencies));

  return app;
}

const mockRegistration = withMainParticipation({
  id: "e5bf65e2-2a6c-48be-81f1-c423cf445dc2",
  createdAt: new Date("2026-01-01T00:00:00Z"),
  updatedAt: new Date("2026-01-01T00:00:00Z"),
  code: "ABC123",
  logtoSubject: "user-123",
  eventId: "3cd6ae8f-6112-4cd9-ae40-65d439b7ad23",
  participationRole: "student",
  categoryId: "c0b82f09-eec3-4fc6-b258-cba85a1a1f33",
  subcategoryId: null,
  grade: 8,
  schoolId: null,
  participantGroupId: null,
  region: "София",
  settlement: "София",
  diet: "omnivore",
  tshirtSize: "m",
  tshirtGender: "male",
  guardianType: "parent",
  parentName: "Иван Иванов",
  parentPhoneNumber: "+359888123456",
  guardianName: null,
  guardianPhoneNumber: null,
  guardianSubject: null,
  transportationType: "personal",
  transportationOptions: null,
  accommodationType: "personal",
  payment: null,
  certificateWritten: false,
  handwrittenCertificate: false,
  turnedInAt: null,
  status: "confirmed",
  cancellationReason: null,
  cancelledAt: null,
  cancelledBySubject: null,
}) as unknown as Registration;

describe("GET /me/registrations", () => {
  test("returns 401 when no token is provided", async () => {
    const app = createTestApp([mockRegistration]);
    const res = await app.request("/me/registrations");
    expect(res.status).toBe(401);
  });

  test("returns empty list when user has no registrations", async () => {
    const app = createTestApp([]);
    const res = await app.request("/me/registrations", {
      headers: { Authorization: "Bearer valid-user" },
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { registrations: unknown[] };
    expect(body.registrations).toEqual([]);
  });

  test("returns list of registrations belonging to authenticated user", async () => {
    const otherUserReg: Registration = {
      ...mockRegistration,
      id: "fa49bf04-d533-4ef1-b582-71c1bfa7dd41",
      logtoSubject: "other-user",
    };

    const app = createTestApp([mockRegistration, otherUserReg]);
    const res = await app.request("/me/registrations", {
      headers: { Authorization: "Bearer valid-user" },
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      registrations: Array<{ id: string; eventId: string }>;
    };
    expect(body.registrations.length).toBe(1);
    expect(body.registrations[0].id).toBe(mockRegistration.id);
    expect(body.registrations[0].eventId).toBe(mockRegistration.eventId);
  });

  test("derives attended from the arrival the Registry recorded", async () => {
    const arrivedReg: Registration = {
      ...mockRegistration,
      id: "fa49bf04-d533-4ef1-b582-71c1bfa7dd44",
    };
    const app = createTestApp([mockRegistration, arrivedReg], [arrivedReg.id]);
    const res = await app.request("/me/registrations", {
      headers: { Authorization: "Bearer valid-user" },
    });
    const body = (await res.json()) as {
      registrations: Array<{ id: string; attended: boolean }>;
    };
    expect(body.registrations.map((r) => [r.id, r.attended])).toEqual([
      [mockRegistration.id, false],
      [arrivedReg.id, true],
    ]);
  });

  test("excludes registrations cancelled by participant and includes registrations cancelled by admin", async () => {
    const participantCancelledReg: Registration = {
      ...mockRegistration,
      id: "fa49bf04-d533-4ef1-b582-71c1bfa7dd42",
      status: "cancelled_by_participant",
    };
    const adminCancelledReg: Registration = {
      ...mockRegistration,
      id: "fa49bf04-d533-4ef1-b582-71c1bfa7dd43",
      status: "cancelled_by_admin",
    };

    const app = createTestApp([
      mockRegistration,
      participantCancelledReg,
      adminCancelledReg,
    ]);
    const res = await app.request("/me/registrations", {
      headers: { Authorization: "Bearer valid-user" },
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      registrations: Array<{ id: string; status: string }>;
    };
    expect(body.registrations.length).toBe(2);
    expect(body.registrations.map((r) => r.id)).toEqual([
      mockRegistration.id,
      adminCancelledReg.id,
    ]);
    expect(
      body.registrations.some((r) => r.status === "cancelled_by_participant"),
    ).toBe(false);
    expect(
      body.registrations.some((r) => r.status === "cancelled_by_admin"),
    ).toBe(true);
  });
});
