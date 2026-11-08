import { describe, expect, test } from "bun:test";
import { Hono } from "hono";
import type { ServerDependencies } from "../../src/bootstrap/create-server-dependencies";
import { isDomainError } from "../../src/core";
import { categoryRoutes } from "../../src/http/routes/category-routes";
import type { AppEnv } from "../../src/http/types";
import {
  fakeCategoryLabelRepository,
  labelRow,
  participationsUsing,
} from "../support/category-labels";

const CATEGORY = "11111111-1111-4111-8111-111111111111";
const DESIGN = "22222222-2222-4222-8222-222222222221";
const CONCEPT = "22222222-2222-4222-8222-222222222222";

function setup(scopes: string[], used: string[] = []) {
  const labels = fakeCategoryLabelRepository([
    labelRow(CATEGORY, "Дизайн", { id: DESIGN, sortOrder: 0 }),
    labelRow(CATEGORY, "Концепция", { id: CONCEPT, sortOrder: 1 }),
  ]);
  const options: unknown[] = [];
  const scope = {
    categoryRepository: {
      get: async (id: string) => (id === CATEGORY ? { id, name: "Гейм дев" } : null),
    },
    categoryLabelRepository: labels,
    participationRepository: participationsUsing(
      used.map((categoryLabelId) => ({ categoryLabelId })),
    ),
  };
  const dependencies = {
    ...scope,
    unitOfWork: {
      run: async (work: (s: typeof scope) => Promise<unknown>, option?: unknown) => {
        options.push(option);
        return work(scope);
      },
    },
  } as unknown as ServerDependencies;
  const app = new Hono<AppEnv>()
    .use("*", async (c, next) => {
      c.set("principal", { type: "user", subject: "admin", scopes });
      return next();
    })
    .onError((error, c) =>
      isDomainError(error)
        ? c.json({ message: error.message }, error.status)
        : c.json({ message: String(error) }, 500),
    )
    .route("", categoryRoutes(dependencies));
  const put = (id: string, body: unknown) =>
    app.request(`/categories/${id}/labels`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  return { put, labels, options };
}

describe("PUT /categories/:id/labels", () => {
  test("is for events:admin only", async () => {
    for (const scope of ["scoring:admin", "system:admin", "accommodation:admin"]) {
      const { put, labels } = setup([scope]);
      expect((await put(CATEGORY, { labels: [] })).status).toBe(403);
      expect(labels.rows).toHaveLength(2);
    }
  });

  test("saves the whole list in one serializable transaction and answers with it", async () => {
    const { put, options } = setup(["events:admin"]);
    const response = await put(CATEGORY, {
      labels: [{ id: CONCEPT, name: " Идея " }, { name: "Звук" }, { id: DESIGN, name: "Дизайн" }],
    });
    expect(response.status).toBe(200);
    const { labels } = (await response.json()) as {
      labels: { id: string; name: string; sortOrder: number }[];
    };
    expect(labels.map((l) => [l.name, l.sortOrder])).toEqual([
      ["Идея", 0],
      ["Звук", 1],
      ["Дизайн", 2],
    ]);
    expect(labels[0]!.id).toBe(CONCEPT);
    expect(options).toEqual([{ isolationLevel: "serializable" }]);
  });

  test("refuses removing a label in use with a 409 and a Bulgarian message", async () => {
    const { put, labels } = setup(["events:admin"], [CONCEPT]);
    const response = await put(CATEGORY, { labels: [{ id: DESIGN, name: "Дизайн" }] });
    expect(response.status).toBe(409);
    expect(((await response.json()) as { message: string }).message).toBe(
      "Етикет „Концепция“ е избран от участници и не може да бъде премахнат",
    );
    expect(labels.rows).toHaveLength(2);
  });

  test("refuses empty and repeated names with a 400", async () => {
    const { put } = setup(["events:admin"]);
    expect((await put(CATEGORY, { labels: [{ name: "  " }] })).status).toBe(400);
    const repeated = await put(CATEGORY, { labels: [{ name: "А" }, { name: "а" }] });
    expect(repeated.status).toBe(400);
    expect(((await repeated.json()) as { message: string }).message).toContain("повтаря");
  });

  test("an unknown category is a 404", async () => {
    const { put } = setup(["events:admin"]);
    expect(
      (await put("33333333-3333-4333-8333-333333333333", { labels: [] })).status,
    ).toBe(404);
  });
});
