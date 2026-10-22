import { describe, expect, test } from "bun:test";
import { Hono } from "hono";
import type { ServerDependencies } from "../../src/bootstrap/create-server-dependencies";
import { isDomainError, type PatchParticipantProfileFields } from "../../src/core";
import { registrationRoutes } from "../../src/http/routes/registration-routes";
import type { AppEnv } from "../../src/http/types";

const registrationId = "11111111-1111-4111-8111-111111111111";

function testApp(scopes: string[] = ["events:admin"], exists = true) {
  const patches: { subject: string; fields: PatchParticipantProfileFields }[] = [];
  const dependencies = {
    registrationRepository: {
      get: async (id: string) =>
        exists && id === registrationId ? { logtoSubject: "participant-1" } : null,
    },
    participantDirectory: {
      patchById: async (subject: string, fields: PatchParticipantProfileFields) => {
        patches.push({ subject, fields });
        return true;
      },
    },
    loggerService: { debug: () => {} },
  } as unknown as ServerDependencies;
  const app = new Hono<AppEnv>()
    .use("*", async (c, next) => {
      c.set("principal", { type: "user", subject: "admin", scopes });
      return next();
    })
    .onError((error, c) => isDomainError(error)
      ? c.json({ message: error.message }, error.status)
      : c.json({ message: "Unexpected error" }, 500))
    .route("", registrationRoutes(dependencies));
  return { app, patches };
}

function patch(app: ReturnType<typeof testApp>["app"], body: unknown) {
  return app.request(`/registrations/${registrationId}/profile`, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("PATCH /registrations/:id/profile", () => {
  test("changes only the validated Logto fields for the registration's subject", async () => {
    const { app, patches } = testApp();
    const response = await patch(app, { givenName: "Мария", gender: "female" });
    expect(response.status).toBe(204);
    expect(patches).toEqual([{ subject: "participant-1", fields: { givenName: "Мария", gender: "female" } }]);
  });

  test("requires events:admin or an accommodation desk", async () => {
    const { app, patches } = testApp([]);
    expect((await patch(app, { givenName: "Мария" })).status).toBe(403);
    expect(patches).toEqual([]);
  });

  test("rejects invalid data and an absent registration without writing", async () => {
    const { app, patches } = testApp();
    expect((await patch(app, { birthdate: "3000-01-01" })).status).toBe(400);
    expect((await patch(app, {})).status).toBe(400);
    expect(patches).toEqual([]);
    expect((await patch(testApp(undefined, false).app, { givenName: "Мария" })).status).toBe(404);
  });
});
