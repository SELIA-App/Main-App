import { describe, expect, test } from "bun:test";
import { Hono } from "hono";
import type { ServerDependencies } from "../../src/bootstrap/create-server-dependencies";
import { isDomainError } from "../../src/core";
import { accommodationOpsRoutes } from "../../src/http/routes/accommodation-ops-routes";
import type { AppEnv } from "../../src/http/types";

const EVENT_ID = "11111111-1111-4111-8111-111111111111";
const REGISTRATION_ID = "22222222-2222-4222-8222-222222222222";

function setup(scopes: string[]) {
  const written: string[] = [];
  const dependencies = {
    unitOfWork: {
      run: (work: (scope: unknown) => unknown) =>
        work({
          registrationRepository: {
            get: async (id: string) => ({ id, eventId: EVENT_ID }),
          },
          participantLogisticsRepository: {
            upsertState: async (input: { registrationId: string }) => {
              written.push(input.registrationId);
              return { ...input, boardedAt: null, boardedBy: null };
            },
          },
        }),
    },
    loggerService: { debug() {}, info() {}, warn() {}, error() {} },
  } as unknown as ServerDependencies;
  const app = new Hono<AppEnv>()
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
  return { app, written };
}

const post = (app: Hono<AppEnv>, body: unknown) =>
  app.request(`/events/${EVENT_ID}/boarding/not-boarded`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });

describe("POST /events/:eventId/boarding/not-boarded", () => {
  test("only logistics:admin marks a selection not aboard", async () => {
    const body = { registrationIds: [REGISTRATION_ID] };
    expect((await post(setup(["logistics:boarding"]).app, body)).status).toBe(403);
    const { app, written } = setup(["logistics:admin"]);
    const response = await post(app, body);
    expect(response.status).toBe(200);
    expect(written).toEqual([REGISTRATION_ID]);
  });

  test("an empty or too long selection is refused", async () => {
    const { app } = setup(["logistics:admin"]);
    expect((await post(app, { registrationIds: [] })).status).toBe(400);
    const many = Array.from({ length: 401 }, () => REGISTRATION_ID);
    expect((await post(app, { registrationIds: many })).status).toBe(400);
  });
});
