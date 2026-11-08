import { describe, expect, test } from "bun:test";
import {
  InvalidRequiredCategoryError,
  updateCategoryFn,
} from "../../src/app/category/updateCategoryFn";
import {
  assertMainCategoryAllowed,
  AdditionalOnlyCategoryError,
} from "../../src/app/category/mainCategoryRule";
import {
  createCategoryBodySchema,
  updateCategoryBodySchema,
  type Category,
} from "../../src/core";
import { category } from "./participation-world";

const TYPE_A = "type-a";
const TYPE_B = "type-b";

function setup(rows: Category[]) {
  const store = new Map(rows.map((c) => [c.id, { ...c }]));
  const categoryRepository = {
    get: async (id: string) => store.get(id) ?? null,
    update: async (id: string, patch: Partial<Category>) => {
      const row = store.get(id);
      return row ? Object.assign(row, patch) : null;
    },
    listByEvent: async (eventId: string) =>
      [...store.values()].filter((c) => c.eventId === eventId),
    listByEventType: async (typeId: string) =>
      [...store.values()].filter((c) => c.eventTypeId === typeId),
  };
  const dependencies = {
    categoryRepository,
    criterionRepository: { listByEventCategory: async () => [] },
    categoryLabelRepository: { listByCategory: async () => [] },
    phaseRepository: {},
  } as never;
  return {
    store,
    update: (id: string, input: Record<string, unknown>) =>
      updateCategoryFn({ id, input: input as never }, dependencies),
  };
}

describe("category settings (update)", () => {
  const rows = [
    category({ id: "recital", name: "Рецитал" }),
    category({ id: "group", name: "Групов рецитал" }),
    category({ id: "other-event", eventId: "event-2" }),
  ];

  test("saves the four settings and returns them", async () => {
    const { update, store } = setup(rows);
    const saved = await update("group", {
      additionalOnly: true,
      hiddenFromPublic: true,
      allowedRoles: ["student", "teacher"],
      requiresCategoryId: "recital",
    });
    expect(saved).toMatchObject({
      additionalOnly: true,
      hiddenFromPublic: true,
      allowedRoles: ["student", "teacher"],
      requiresCategoryId: "recital",
    });
    expect(store.get("group")).toMatchObject({ additionalOnly: true });
  });

  test("null clears the role restriction and the requirement; omitted fields stay", async () => {
    const { update } = setup([
      category({ id: "recital" }),
      category({
        id: "group",
        allowedRoles: ["teacher"],
        requiresCategoryId: "recital",
        hiddenFromPublic: true,
      }),
    ]);
    const saved = await update("group", { allowedRoles: null, requiresCategoryId: null });
    expect(saved).toMatchObject({
      allowedRoles: null,
      requiresCategoryId: null,
      hiddenFromPublic: true,
    });
  });

  test("the body refuses an empty role list and an unknown role", () => {
    expect(updateCategoryBodySchema.safeParse({ allowedRoles: [] }).success).toBe(false);
    expect(updateCategoryBodySchema.safeParse({ allowedRoles: ["pilot"] }).success).toBe(false);
    expect(updateCategoryBodySchema.safeParse({ requiresCategoryId: "recital" }).success).toBe(false);
    expect(
      updateCategoryBodySchema.safeParse({
        additionalOnly: true,
        allowedRoles: null,
        requiresCategoryId: "5f4d1c52-0000-4000-8000-000000000001",
      }).success,
    ).toBe(true);
    expect(createCategoryBodySchema.safeParse({ name: "X" }).success).toBe(true);
  });

  test("the required category cannot be the category itself", async () => {
    const { update } = setup(rows);
    await expect(update("group", { requiresCategoryId: "group" })).rejects.toBeInstanceOf(
      InvalidRequiredCategoryError,
    );
  });

  test("the required category must be of the same event, and must exist", async () => {
    const { update, store } = setup(rows);
    for (const id of ["other-event", "missing"]) {
      const error = await update("group", { requiresCategoryId: id }).catch((e) => e);
      expect(error).toBeInstanceOf(InvalidRequiredCategoryError);
      expect(error.status).toBe(400);
    }
    expect(store.get("group")!.requiresCategoryId).toBeNull();
  });

  test("requirements cannot go round in a circle", async () => {
    const { update } = setup([
      category({ id: "a", requiresCategoryId: "b" }),
      category({ id: "b", requiresCategoryId: "c" }),
      category({ id: "c" }),
    ]);
    const error = await update("c", { requiresCategoryId: "a" }).catch((e) => e);
    expect(error).toBeInstanceOf(InvalidRequiredCategoryError);
    expect(error.message).toContain("кръг");
  });

  test("a template may require another template of the same event type only", async () => {
    const { update } = setup([
      category({ id: "t1", eventId: null, eventTypeId: TYPE_A }),
      category({ id: "t2", eventId: null, eventTypeId: TYPE_A }),
      category({ id: "t3", eventId: null, eventTypeId: TYPE_B }),
      category({ id: "event-copy", eventId: "event-1", eventTypeId: null }),
    ]);
    await expect(update("t1", { requiresCategoryId: "t2" })).resolves.toMatchObject({
      requiresCategoryId: "t2",
    });
    for (const id of ["t3", "event-copy"]) {
      await expect(update("t1", { requiresCategoryId: id })).rejects.toBeInstanceOf(
        InvalidRequiredCategoryError,
      );
    }
  });

  test("an event's category cannot require a template", async () => {
    const { update } = setup([
      category({ id: "mine" }),
      category({ id: "tpl", eventId: null, eventTypeId: TYPE_A }),
    ]);
    await expect(update("mine", { requiresCategoryId: "tpl" })).rejects.toBeInstanceOf(
      InvalidRequiredCategoryError,
    );
  });

  test("an unknown category is null, as before", async () => {
    const { update } = setup(rows);
    expect(await update("missing", { hiddenFromPublic: true })).toBeNull();
  });
});

describe("assertMainCategoryAllowed", () => {
  const only = category({ id: "only", name: "Групов рецитал", additionalOnly: true });

  test("refuses an additional-only category with a Bulgarian 4xx message", () => {
    let error: unknown;
    try {
      assertMainCategoryAllowed(only);
    } catch (e) {
      error = e;
    }
    expect(error).toBeInstanceOf(AdditionalOnlyCategoryError);
    expect((error as AdditionalOnlyCategoryError).status).toBe(400);
    expect((error as Error).message).toBe(
      "Категория „Групов рецитал“ е само допълнителна и не може да бъде основна категория",
    );
  });

  test("lets an ordinary category, no category, and an unchanged value through", () => {
    assertMainCategoryAllowed(category({ id: "x" }));
    assertMainCategoryAllowed(null);
    assertMainCategoryAllowed(undefined);
    assertMainCategoryAllowed(only, "only");
    expect(() => assertMainCategoryAllowed(only, "another")).toThrow(
      AdditionalOnlyCategoryError,
    );
  });
});
