import { describe, expect, test } from "bun:test";
import { Hono } from "hono";
import type { ServerDependencies } from "../../src/bootstrap/create-server-dependencies";
import type { Registration } from "../../src/core";
import { certificateRoutes } from "../../src/http/routes/certificate-routes";
import type { AppEnv } from "../../src/http/types";
import { withMainParticipation } from "../support/participations";

const REGISTRATION_ID = "22222222-2222-4222-8222-222222222222";

const registration = withMainParticipation({
  id: REGISTRATION_ID,
  status: "confirmed",
  certificateWritten: false,
  handwrittenCertificate: false,
}) as unknown as Registration;

function createTestApp(scopes: string[], status = "confirmed") {
  /** Writes of the main participation's certificate flag. */
  const updates: Record<string, unknown>[] = [];
  /** Writes of the registration's own handwritten flag. */
  const registrationUpdates: Record<string, unknown>[] = [];
  const dependencies = {
    registrationRepository: {
      get: async (id: string) =>
        id === REGISTRATION_ID ? { ...registration, status } : null,
      update: async (_id: string, input: Record<string, unknown>) => {
        registrationUpdates.push(input);
        return { ...registration, ...input };
      },
    },
    participationRepository: {
      updateMain: async (_registrationId: string, input: Record<string, unknown>) => {
        updates.push(input);
        return null;
      },
    },
    unitOfWork: {
      run: (work: (scope: unknown) => Promise<unknown>) => work(dependencies),
    },
  } as unknown as ServerDependencies;

  const app = new Hono<AppEnv>();
  app.use("*", async (c, next) => {
    c.set("principal", { type: "user", subject: "staff-1", scopes });
    return next();
  });
  app.route("/", certificateRoutes(dependencies));
  return { app, updates };
}

const patch = (app: Hono<AppEnv>, body: unknown, id = REGISTRATION_ID) =>
  app.request(`/registrations/${id}/certificate`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

describe("certificate route", () => {
  test("scoring:certificates and scoring:admin set the flags", async () => {
    for (const scope of ["scoring:certificates", "scoring:admin"]) {
      const { app, updates } = createTestApp([scope]);
      const response = await patch(app, { certificateWritten: true });
      expect(response.status).toBe(200);
      expect(updates).toEqual([{ certificateWritten: true }]);
    }
  });

  test("other permissions are refused", async () => {
    for (const scope of ["events:admin", "scoring:coordinator", "scoring:turn-in"]) {
      const { app, updates } = createTestApp([scope]);
      expect((await patch(app, { certificateWritten: true })).status).toBe(403);
      expect(updates).toHaveLength(0);
    }
  });

  test("an empty body and an unknown registration fail", async () => {
    const { app } = createTestApp(["scoring:certificates"]);
    expect((await patch(app, {})).status).toBe(400);
    expect(
      (
        await patch(
          app,
          { handwrittenCertificate: true },
          "33333333-3333-4333-8333-333333333333",
        )
      ).status,
    ).toBe(404);
  });
});
