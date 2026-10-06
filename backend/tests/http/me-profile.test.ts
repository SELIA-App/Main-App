import { describe, expect, test } from "bun:test";
import { Hono } from "hono";
import type { ServerDependencies } from "../../src/bootstrap/create-server-dependencies";
import {
  isDomainError,
  type LoggerService,
  type ParticipantProfile,
  type PatchParticipantProfileFields,
} from "../../src/core";
import { meRoutes } from "../../src/http/routes/me-routes";
import type { AppEnv } from "../../src/http/types";

const noopLogger: LoggerService = {
  debug: () => {},
  info: () => {},
  warn: () => {},
  error: () => {},
};

const emptyProfile: ParticipantProfile = {
  id: "user-1",
  username: null,
  email: "user@example.com",
  phone: null,
  name: null,
  givenName: null,
  middleName: null,
  familyName: null,
  birthdate: null,
  gender: null,
  githubUsername: null,
  discordId: null,
  avatar: null,
  customData: {},
};

const filledProfile: ParticipantProfile = {
  ...emptyProfile,
  givenName: "Мария",
  middleName: "Иванова",
  familyName: "Петрова",
  birthdate: "2008-05-01",
  gender: "female",
};

function createTestApp({
  profile = emptyProfile,
  participantCode = null,
}: { profile?: ParticipantProfile | null; participantCode?: string | null } = {}) {
  const patches: PatchParticipantProfileFields[] = [];
  const customData: Record<string, unknown>[] = [];
  const directory = {
    findById: async () => profile,
    findByIdFresh: async () => profile,
    patchById: async (_subject: string, fields: PatchParticipantProfileFields) => {
      patches.push(fields);
      return true;
    },
    mergeCustomData: async (_subject: string, data: Record<string, unknown>) => {
      if (!profile) return false;
      customData.push(data);
      return true;
    },
  };
  const dependencies = {
    loggerService: noopLogger,
    participantRepository: {
      findBySubject: async () =>
        participantCode === undefined ? null : { logtoSubject: "user-1", code: participantCode },
    },
    serviceHost: { getParticipantDirectory: () => directory },
  } as unknown as ServerDependencies;

  const app = new Hono<AppEnv>()
    .use("*", async (c, next) => {
      c.set("principal", { type: "user", subject: "user-1", scopes: [] });
      return next();
    })
    .onError((error, c) => {
      if (isDomainError(error)) {
        return c.json({ message: error.message }, error.status);
      }
      return c.json({ message: "Възникна неочаквана грешка. Опитайте отново" }, 500);
    })
    .route("", meRoutes(dependencies));

  return { app, patches, customData };
}

const json = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

describe("PATCH /me/profile (fill in once)", () => {
  test("fills in personal details that are still missing", async () => {
    const { app, patches } = createTestApp();

    const res = await app.request(
      "/me/profile",
      json("PATCH", { givenName: "Мария", birthdate: "2008-05-01", gender: "female" }),
    );

    expect(res.status).toBe(204);
    expect(patches).toEqual([
      { givenName: "Мария", birthdate: "2008-05-01", gender: "female" },
    ]);
  });

  test("accepts re-sending the values that are already set without writing", async () => {
    const { app, patches } = createTestApp({ profile: filledProfile });

    const res = await app.request(
      "/me/profile",
      json("PATCH", {
        givenName: "Мария",
        middleName: "Иванова",
        familyName: "Петрова",
        birthdate: "2008-05-01",
        gender: "female",
      }),
    );

    expect(res.status).toBe(204);
    expect(patches).toEqual([]);
  });

  test("rejects changing a detail that is already set", async () => {
    const { app, patches } = createTestApp({ profile: filledProfile });

    const res = await app.request(
      "/me/profile",
      json("PATCH", { familyName: "Георгиева", birthdate: "2000-01-01" }),
    );

    expect(res.status).toBe(409);
    expect(patches).toEqual([]);
  });

  test("fills in only the missing fields of a partly filled profile", async () => {
    const { app, patches } = createTestApp({
      profile: { ...filledProfile, gender: null },
    });

    const res = await app.request(
      "/me/profile",
      json("PATCH", { givenName: "Мария", gender: "female" }),
    );

    expect(res.status).toBe(204);
    expect(patches).toEqual([{ gender: "female" }]);
  });

  test("treats empty and whitespace-only details as missing", async () => {
    const { app, patches } = createTestApp({
      profile: { ...filledProfile, givenName: "", middleName: "   " },
    });

    const res = await app.request(
      "/me/profile",
      json("PATCH", { givenName: "Мария", middleName: "Иванова" }),
    );

    expect(res.status).toBe(204);
    expect(patches).toEqual([{ givenName: "Мария", middleName: "Иванова" }]);
  });

  test("returns 404 for an unknown participant", async () => {
    const { app } = createTestApp({ profile: null });

    const res = await app.request("/me/profile", json("PATCH", { gender: "male" }));

    expect(res.status).toBe(404);
  });
});

describe("PUT /me/teacher-subject", () => {
  test("stores the subject in Logto customData", async () => {
    const { app, customData } = createTestApp({ profile: filledProfile });

    const res = await app.request(
      "/me/teacher-subject",
      json("PUT", { teacherSubject: " Математика " }),
    );

    expect(res.status).toBe(204);
    expect(customData).toEqual([{ teacherSubject: "Математика" }]);
  });

  test("rejects a subject that isn't written in Cyrillic", async () => {
    const { app, customData } = createTestApp({ profile: filledProfile });

    const res = await app.request(
      "/me/teacher-subject",
      json("PUT", { teacherSubject: "Math" }),
    );

    expect(res.status).toBe(400);
    expect(customData).toEqual([]);
  });
});

describe("GET /me/participant-code", () => {
  test("returns the caller's participant code", async () => {
    const { app } = createTestApp({ participantCode: "24001" });

    const res = await app.request("/me/participant-code");

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ participantCode: "24001" });
  });

  test("returns null before the first registration", async () => {
    const { app } = createTestApp({ participantCode: null });

    const res = await app.request("/me/participant-code");

    expect(await res.json()).toEqual({ participantCode: null });
  });
});
