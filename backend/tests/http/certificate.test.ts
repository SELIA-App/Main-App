import { describe, expect, test } from "bun:test";
import { Hono } from "hono";
import type { ServerDependencies } from "../../src/bootstrap/create-server-dependencies";
import { isDomainError, type Registration } from "../../src/core";
import { certificateRoutes } from "../../src/http/routes/certificate-routes";
import type { AppEnv } from "../../src/http/types";
import { additionalParticipationOf, withMainParticipation } from "../support/participations";

const REGISTRATION_ID = "22222222-2222-4222-8222-222222222222";
const CATEGORY_ID = "44444444-4444-4444-8444-444444444444";
const OTHER_CATEGORY_ID = "55555555-5555-4555-8555-555555555555";

const registration = {
  ...withMainParticipation({
    id: REGISTRATION_ID,
    status: "confirmed",
  }),
} as unknown as Registration;
registration.participations.push(
  additionalParticipationOf(REGISTRATION_ID, "extra-1", CATEGORY_ID),
);

function createTestApp(scopes: string[], status = "confirmed") {
  /** Writes of a participation's certificate, with the participation id. */
  const updates: { id: string; fields: Record<string, unknown> }[] = [];
  const dependencies = {
    registrationRepository: {
      get: async (id: string) =>
        id === REGISTRATION_ID ? { ...registration, status } : null,
    },
    participationRepository: {
      update: async (id: string, fields: Record<string, unknown>) => {
        updates.push({ id, fields });
        return null;
      },
    },
    unitOfWork: {
      run: (work: (scope: unknown) => Promise<unknown>) => work(dependencies),
    },
  } as unknown as ServerDependencies;

  const app = new Hono<AppEnv>().onError((error, c) =>
    isDomainError(error)
      ? c.json({ message: error.message }, error.status)
      : c.json({ message: String(error) }, 500),
  );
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
  test("scoring:certificates and scoring:admin mark the main participation without a category", async () => {
    for (const scope of ["scoring:certificates", "scoring:admin"]) {
      const { app, updates } = createTestApp([scope]);
      const response = await patch(app, { certificateStatus: "written" });
      expect(response.status).toBe(200);
      expect(updates).toEqual([
        {
          id: `${REGISTRATION_ID}-main`,
          fields: { certificateStatus: "written" },
        },
      ]);
    }
  });

  test("a category marks the participation in it, and only that one", async () => {
    const { app, updates } = createTestApp(["scoring:certificates"]);
    const response = await patch(app, { certificateStatus: "written", categoryId: CATEGORY_ID });
    expect(response.status).toBe(200);
    expect(updates).toEqual([
      { id: "extra-1", fields: { certificateStatus: "written" } },
    ]);
    const body = (await response.json()) as { registration: Record<string, unknown> };
    expect(body.registration).not.toHaveProperty("handwrittenCertificate");
  });

  test("handwritten marks it written by hand, of a category or the main participation", async () => {
    const { app, updates } = createTestApp(["scoring:certificates"]);
    const response = await patch(app, {
      certificateStatus: "handwritten",
      categoryId: CATEGORY_ID,
    });
    expect(response.status).toBe(200);
    await patch(app, { certificateStatus: "handwritten" });
    expect(updates).toEqual([
      { id: "extra-1", fields: { certificateStatus: "handwritten" } },
      {
        id: `${REGISTRATION_ID}-main`,
        fields: { certificateStatus: "handwritten" },
      },
    ]);
  });

  test("not needed marks that no certificate will be made", async () => {
    const { app, updates } = createTestApp(["scoring:certificates"]);
    const response = await patch(app, {
      certificateStatus: "not_needed",
      categoryId: CATEGORY_ID,
    });
    expect(response.status).toBe(200);
    expect(updates).toEqual([
      { id: "extra-1", fields: { certificateStatus: "not_needed" } },
    ]);
  });

  test("back to not written", async () => {
    const { app, updates } = createTestApp(["scoring:certificates"]);
    expect((await patch(app, { certificateStatus: "not_written" })).status).toBe(200);
    expect(updates).toEqual([
      { id: `${REGISTRATION_ID}-main`, fields: { certificateStatus: "not_written" } },
    ]);
  });

  test("a category the person is not in is a 409 and writes nothing", async () => {
    const { app, updates } = createTestApp(["scoring:certificates"]);
    const response = await patch(app, { certificateStatus: "written", categoryId: OTHER_CATEGORY_ID });
    expect(response.status).toBe(409);
    expect(updates).toHaveLength(0);
  });

  test("other permissions are refused", async () => {
    for (const scope of ["events:admin", "scoring:coordinator", "scoring:turn-in"]) {
      const { app, updates } = createTestApp([scope]);
      expect((await patch(app, { certificateStatus: "written" })).status).toBe(403);
      expect(updates).toHaveLength(0);
    }
  });

  test("a cancelled registration is refused", async () => {
    const { app, updates } = createTestApp(["scoring:certificates"], "cancelled_by_admin");
    expect((await patch(app, { certificateStatus: "written" })).status).toBe(409);
    expect(updates).toHaveLength(0);
  });

  test("an empty body, an unknown status, the old flags and an unknown registration fail", async () => {
    const { app } = createTestApp(["scoring:certificates"]);
    expect((await patch(app, {})).status).toBe(400);
    expect((await patch(app, { certificateStatus: "printed" })).status).toBe(400);
    expect((await patch(app, { certificateWritten: true })).status).toBe(400);
    expect((await patch(app, { handwrittenCertificate: true })).status).toBe(400);
    expect(
      (
        await patch(
          app,
          { certificateStatus: "written" },
          "33333333-3333-4333-8333-333333333333",
        )
      ).status,
    ).toBe(404);
  });
});
