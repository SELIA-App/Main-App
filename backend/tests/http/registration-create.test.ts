import { describe, expect, test } from "bun:test";
import { Hono } from "hono";
import type { ServerDependencies } from "../../src/bootstrap/create-server-dependencies";
import type { ParticipantProfile } from "../../src/core";
import { registrationRoutes } from "../../src/http/routes/registration-routes";
import type { AppEnv } from "../../src/http/types";
import { withMainParticipation } from "../support/participations";

const EVENT_ID = "11111111-1111-4111-8111-111111111111";
const SCHOOL_ID = "22222222-2222-4222-8222-222222222222";

const completeProfile: ParticipantProfile = {
  id: "user-1",
  username: null,
  email: null,
  phone: "0881234567",
  name: "Мария Иванова Петрова",
  givenName: "Мария",
  middleName: "Иванова",
  familyName: "Петрова",
  birthdate: "1980-01-20",
  gender: "female",
  githubUsername: null,
  discordId: null,
  avatar: null,
  customData: { teacherSubject: "Математика" },
};

const completeTeacherRegistration = {
  participationRole: "teacher",
  schoolId: SCHOOL_ID,
  region: "София-град",
  settlement: "София",
  tshirtSize: "m",
  tshirtGender: "female",
  transportationType: "personal",
  accommodationType: "personal",
};

const completeStudentRegistration = {
  participationRole: "student",
  categoryId: "33333333-3333-4333-8333-333333333333",
  subcategoryId: "44444444-4444-4444-8444-444444444444",
  grade: 10,
  schoolId: SCHOOL_ID,
  region: "София-град",
  settlement: "София",
  tshirtSize: "m",
  tshirtGender: "female",
  guardianType: "parent",
  parentName: "Мария Иванова",
  parentPhoneNumber: "0881234567",
  transportationType: "personal",
  accommodationType: "personal",
};

function createTestApp(
  profile: ParticipantProfile | null,
  existingRegistration: {
    participationRole: "student";
    guardianType: "parent";
  } | null = null,
  { failCustomDataWrite = false }: { failCustomDataWrite?: boolean } = {},
) {
  let createCalls = 0;
  const scope = {
    eventRepository: {
      get: async () => ({
        id: EVENT_ID,
        status: "open",
        registrationOpensAt: null,
        registrationClosesAt: null,
      }),
    },
    registrationRepository: {
      findBySubjectAndEvent: async () => existingRegistration,
      findAdminCancelledBySubjectAndEvent: async () => null,
      create: async (input: Record<string, unknown>) => {
        createCalls += 1;
        // Like the real one: the registration starts with its main participation.
        const { mainParticipation, ...fields } = input as {
          mainParticipation?: { categoryId?: string | null; subcategoryId?: string | null };
        } & Record<string, unknown>;
        return withMainParticipation({
          id: "registration-1",
          ...fields,
          categoryId: mainParticipation?.categoryId ?? null,
          subcategoryId: mainParticipation?.subcategoryId ?? null,
        });
      },
    },
    categoryRepository: {
      get: async (id: string) => ({
        id,
        name: "Рецитал",
        additionalOnly: false,
      }),
    },
    categoryLabelRepository: { listByCategory: async () => [] },
    participantRepository: {
      ensureCode: async () => "12345",
    },
    transportOptionGroupRepository: {
      listByEvent: async () => [],
    },
  };

  const syncedCustomData: Record<string, unknown>[] = [];
  const dependencies = {
    participantDirectory: {
      findById: async () => profile,
      findByIdFresh: async () => profile,
      mergeCustomData: async (_subject: string, data: Record<string, unknown>) => {
        if (failCustomDataWrite) throw new Error("Logto is down");
        syncedCustomData.push(data);
        return true;
      },
    },
    loggerService: { debug() {}, info() {}, warn() {}, error() {} },
    registrationRepository: scope.registrationRepository,
    unitOfWork: {
      run: async (work: (dependencies: typeof scope) => Promise<unknown>) =>
        work(scope),
    },
  } as unknown as ServerDependencies;

  const app = new Hono<AppEnv>();
  app.use("*", async (c, next) => {
    c.set("principal", { type: "user", subject: "user-1", scopes: [] });
    return next();
  });
  app.route("/", registrationRoutes(dependencies));

  return { app, createCalls: () => createCalls, syncedCustomData };
}

async function register(
  app: Hono<AppEnv>,
  body: Record<string, unknown>,
): Promise<Response> {
  return app.request(`/events/${EVENT_ID}/registrations`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("POST /events/:eventId/registrations", () => {
  test("rejects the role-only payload that bypassed the registration wizard", async () => {
    const { app, createCalls } = createTestApp(completeProfile);

    const response = await register(app, { participationRole: "teacher" });

    expect(response.status).toBe(400);
    expect(createCalls()).toBe(0);
  });

  test("rejects a complete form when the account profile is incomplete", async () => {
    const { app, createCalls } = createTestApp({
      ...completeProfile,
      givenName: null,
      middleName: null,
      familyName: null,
      birthdate: null,
      gender: null,
    });

    const response = await register(app, completeTeacherRegistration);

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      message:
        "Преди регистрация попълнете собствено, бащино и фамилно име, рождена дата и пол",
    });
    expect(createCalls()).toBe(0);
  });

  test("rejects a teacher whose profile has no valid teaching subject", async () => {
    const { app, createCalls } = createTestApp({
      ...completeProfile,
      customData: {},
    });

    const response = await register(app, completeTeacherRegistration);

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      message:
        "За регистрация като учител посочете предмета, който преподавате",
    });
    expect(createCalls()).toBe(0);
  });

  test("rejects an adult-only role for a participant under 18", async () => {
    const { app, createCalls } = createTestApp({
      ...completeProfile,
      birthdate: "2015-01-20",
    });

    const response = await register(app, completeTeacherRegistration);

    expect(response.status).toBe(400);
    expect(createCalls()).toBe(0);
  });

  test("rejects student registration for a participant aged 20 or older", async () => {
    const { app, createCalls } = createTestApp(completeProfile);

    const response = await register(app, completeStudentRegistration);

    expect(response.status).toBe(400);
    expect(createCalls()).toBe(0);
  });

  test("rejects standalone guardian selection for a student under 18", async () => {
    const { app, createCalls } = createTestApp({
      ...completeProfile,
      birthdate: "2015-01-20",
    });

    const response = await register(app, {
      ...completeStudentRegistration,
      guardianType: "standalone",
    });

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      message: "Ученици под 18 години се регистрират с родител или придружител",
    });
    expect(createCalls()).toBe(0);
  });

  test("allows standalone guardian selection for an adult student", async () => {
    const { app, createCalls } = createTestApp({
      ...completeProfile,
      birthdate: "2008-01-20",
    });

    const response = await register(app, {
      ...completeStudentRegistration,
      guardianType: "standalone",
    });

    expect(response.status).toBe(201);
    expect(createCalls()).toBe(1);
  });

  test("rejects changing an underage student's guardian type to standalone", async () => {
    const { app, createCalls } = createTestApp(
      {
        ...completeProfile,
        birthdate: "2015-01-20",
      },
      { participationRole: "student", guardianType: "parent" },
    );

    const response = await app.request(
      `/events/${EVENT_ID}/registrations/me`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ guardianType: "standalone" }),
      },
    );

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      message: "Ученици под 18 години се регистрират с родител или придружител",
    });
    expect(createCalls()).toBe(0);
  });

  test("creates a registration only after form and profile checks pass", async () => {
    const { app, createCalls, syncedCustomData } = createTestApp(completeProfile);

    const response = await register(app, completeTeacherRegistration);

    expect(response.status).toBe(201);
    expect(createCalls()).toBe(1);
    // The participant code is mirrored into Logto after the registration.
    expect(syncedCustomData).toEqual([{ participantCode: "12345" }]);
  });

  test("still registers when mirroring the participant code to Logto fails", async () => {
    const { app, createCalls, syncedCustomData } = createTestApp(
      completeProfile,
      null,
      { failCustomDataWrite: true },
    );

    const response = await register(app, completeTeacherRegistration);

    expect(response.status).toBe(201);
    expect(createCalls()).toBe(1);
    expect(syncedCustomData).toEqual([]);
  });
});
