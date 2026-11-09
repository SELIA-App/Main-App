import { describe, expect, test } from "bun:test";
import { Hono } from "hono";
import type { ServerDependencies } from "../../src/bootstrap/create-server-dependencies";
import { isDomainError } from "../../src/core";
import { participationRoutes } from "../../src/http/routes/participation-routes";
import { registrationRoutes } from "../../src/http/routes/registration-routes";
import type { AppEnv } from "../../src/http/types";
import { category, student, world } from "../participation/participation-world";

const EVENT = "event-1";
const REC = "00000000-0000-4000-8000-0000000000a1";
const ANEC = "00000000-0000-4000-8000-0000000000a2";
const POET = "00000000-0000-4000-8000-0000000000a3";
const GROUP = "00000000-0000-4000-8000-0000000000a4";
const P_GROUP = "00000000-0000-4000-8000-0000000000b1";
const BASE = `/events/${EVENT}/participants/r1/participations`;

function setup(scopes: string[]) {
  const w = world({
    registrations: [
      student("r1", REC, [{ id: P_GROUP, categoryId: GROUP }]),
    ],
    categories: [
      category({ id: REC, name: "Рецитал" }),
      category({ id: ANEC, name: "Анекдот" }),
      category({ id: POET, name: "Поезия" }),
      category({ id: GROUP, name: "Групов рецитал", requiresCategoryId: REC }),
    ],
  });
  const scope = {
    ...w.dependencies,
    transportOptionGroupRepository: { listByEvent: async () => [] },
    busAssignmentRepository: { deleteByRegistrations: async () => {} },
    roomAssignmentRepository: { deleteByRegistrations: async () => {} },
  };
  const dependencies = {
    ...scope,
    unitOfWork: { run: async (work: (s: typeof scope) => Promise<unknown>) => work(scope) },
  } as unknown as ServerDependencies;
  const app = new Hono<AppEnv>()
    .use("*", async (c, next) => {
      c.set("principal", { type: "user", subject: "staff-1", scopes });
      return next();
    })
    .onError((error, c) =>
      isDomainError(error)
        ? c.json(
            error.issues !== undefined
              ? { message: error.message, issues: error.issues }
              : { message: error.message },
            error.status,
          )
        : c.json({ message: String(error) }, 500),
    )
    .route("", participationRoutes(dependencies))
    .route("", registrationRoutes(dependencies));
  return { app, w };
}

const send = (app: Hono<AppEnv>, method: string, path: string, body?: unknown) =>
  app.request(path, {
    method,
    headers: { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

describe("participation routes: access", () => {
  test("scoring:admin, scoring:coordinator and events:admin may use all three", async () => {
    for (const scope of ["scoring:admin", "scoring:coordinator", "events:admin"]) {
      const { app } = setup([scope]);
      expect((await send(app, "GET", BASE)).status).toBe(200);
      expect((await send(app, "POST", BASE, { categoryId: ANEC })).status).toBe(201);
      const list = (await (await send(app, "GET", BASE)).json()) as {
        participations: { id: string; isMain: boolean }[];
      };
      const added = list.participations.find((p) => p.id !== "r1-main" && p.id !== P_GROUP)!;
      expect((await send(app, "DELETE", `${BASE}/${added.id}`)).status).toBe(204);
    }
  });

  test("the Registry may list and add, but not remove", async () => {
    for (const scope of ["accommodation:arrivals", "accommodation:admin"]) {
      const { app, w } = setup([scope]);
      expect((await send(app, "GET", BASE)).status).toBe(200);
      expect((await send(app, "POST", BASE, { categoryId: ANEC })).status).toBe(201);
      expect((await send(app, "DELETE", `${BASE}/${P_GROUP}`)).status).toBe(403);
      expect(w.participationsOf("r1")).toHaveLength(3);
    }
  });

  test("other desks are refused", async () => {
    for (const scope of ["scoring:turn-in", "scoring:certificates", "accommodation:rooms", "logistics:admin"]) {
      const { app, w } = setup([scope]);
      expect((await send(app, "GET", BASE)).status).toBe(403);
      expect((await send(app, "POST", BASE, { categoryId: ANEC })).status).toBe(403);
      expect((await send(app, "DELETE", `${BASE}/${P_GROUP}`)).status).toBe(403);
      expect(w.participationsOf("r1")).toHaveLength(2);
    }
  });
});

describe("participation routes: behaviour", () => {
  test("GET lists the main one first, with names", async () => {
    const { app } = setup(["scoring:admin"]);
    const body = (await (await send(app, "GET", BASE)).json()) as {
      participations: { isMain: boolean; categoryName: string }[];
    };
    expect(body.participations.map((p) => [p.isMain, p.categoryName])).toEqual([
      [true, "Рецитал"],
      [false, "Групов рецитал"],
    ]);
  });

  test("POST validates the body and answers 201 with the participation", async () => {
    const { app } = setup(["scoring:admin"]);
    expect((await send(app, "POST", BASE, {})).status).toBe(400);
    const response = await send(app, "POST", BASE, { categoryId: ANEC });
    expect(response.status).toBe(201);
    expect(((await response.json()) as { participation: unknown }).participation).toMatchObject({
      isMain: false,
      categoryId: ANEC,
      categoryName: "Анекдот",
    });
  });

  test("POST of a category already held is 409 with a Bulgarian message", async () => {
    const { app } = setup(["scoring:admin"]);
    const response = await send(app, "POST", BASE, { categoryId: REC });
    expect(response.status).toBe(409);
    expect(((await response.json()) as { message: string }).message).toContain("вече участва");
  });

  test("DELETE of the main participation is 409; of an unknown one 404", async () => {
    const { app } = setup(["scoring:admin"]);
    expect((await send(app, "DELETE", `${BASE}/r1-main`)).status).toBe(409);
    expect((await send(app, "DELETE", `${BASE}/missing`)).status).toBe(404);
  });
});

describe("PATCH /registrations/:id: main-category change", () => {
  test("answers 409 with the participations; the same request with removeParticipationIds goes through", async () => {
    const { app, w } = setup(["events:admin"]);

    const refused = await send(app, "PATCH", "/registrations/r1", { categoryId: POET });
    expect(refused.status).toBe(409);
    const body = (await refused.json()) as {
      message: string;
      issues: {
        code: string;
        affectedParticipationIds: string[];
        participations: { id: string; affected: boolean }[];
      };
    };
    expect(body.issues.code).toBe("main_category_change_affects_participations");
    expect(body.issues.affectedParticipationIds).toEqual([P_GROUP]);
    expect(body.issues.participations.map((p) => p.id)).toEqual(["r1-main", P_GROUP]);
    expect(w.participationsOf("r1")).toHaveLength(2);

    const accepted = await send(app, "PATCH", "/registrations/r1", {
      categoryId: POET,
      removeParticipationIds: [P_GROUP],
    });
    expect(accepted.status).toBe(200);
    expect(w.participationsOf("r1").map((p) => p.categoryId)).toEqual([POET]);
  });

  test("the removal list must be uuids", async () => {
    const { app } = setup(["events:admin"]);
    const response = await send(app, "PATCH", "/registrations/r1", {
      removeParticipationIds: ["not-a-uuid"],
    });
    expect(response.status).toBe(400);
  });
});
