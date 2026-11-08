import { describe, expect, test } from "bun:test";
import {
  assertMainLabelAllowed,
  CategoryHasNoLabelsError,
  CategoryLabelRequiredError,
  ForeignCategoryLabelError,
} from "../../src/app/category/categoryLabelRule";
import {
  copyCategoryLabelsFn,
  CategoryLabelInUseError,
  InvalidCategoryLabelsError,
  setCategoryLabelsFn,
} from "../../src/app/category/categoryLabelFns";
import { loadCriteriaForCategoriesFn } from "../../src/app/category/loadCriteriaForCategoriesFn";
import { createRegistrationFn } from "../../src/app/registration/createRegistrationFn";
import { updateMyRegistrationFn } from "../../src/app/registration/myRegistrationFns";
import { updateRegistrationFn } from "../../src/app/registration/updateRegistrationFn";
import {
  setCategoryLabelsBodySchema,
  mainParticipation,
  type CategoryLabel,
} from "../../src/core";
import {
  fakeCategoryLabelRepository,
  labelRow,
  participationsUsing,
} from "../support/category-labels";
import { category, student, world } from "./participation-world";

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const GAME = uuid(1);
const OTHER = uuid(2);
const NONE = uuid(3);
const L_DESIGN = uuid(11);
const L_CONCEPT = uuid(12);
const L_ROBOT = uuid(13);
const design = labelRow(GAME, "Дизайн", { id: L_DESIGN, sortOrder: 0 });
const concept = labelRow(GAME, "Концепция", { id: L_CONCEPT, sortOrder: 1 });
const robot = labelRow(OTHER, "Начинаещи", { id: L_ROBOT });

const categories = [
  category({ id: GAME, name: "Гейм дев" }),
  category({ id: OTHER, name: "Роботика" }),
  category({ id: NONE, name: "Поезия" }),
];

const labelsOf = (rows: CategoryLabel[]) =>
  fakeCategoryLabelRepository(rows.map((r) => ({ ...r })));

describe("the main label rule", () => {
  const cat = { id: GAME, name: "Гейм дев" };

  test("a category with labels needs one of them", () => {
    expect(() => assertMainLabelAllowed(cat, [design, concept], null)).toThrow(
      CategoryLabelRequiredError,
    );
    expect(() => assertMainLabelAllowed(cat, [design, concept], undefined)).toThrow(
      /Изберете етикет за категория „Гейм дев“/,
    );
    expect(() => assertMainLabelAllowed(cat, [design, concept], L_CONCEPT)).not.toThrow();
  });

  test("a label of another category is refused", () => {
    expect(() => assertMainLabelAllowed(cat, [design, concept], L_ROBOT)).toThrow(
      ForeignCategoryLabelError,
    );
  });

  test("a category without labels takes none; neither does no category", () => {
    expect(() => assertMainLabelAllowed(cat, [], L_DESIGN)).toThrow(
      CategoryHasNoLabelsError,
    );
    expect(() => assertMainLabelAllowed(cat, [], null)).not.toThrow();
    expect(() => assertMainLabelAllowed(null, [], L_DESIGN)).toThrow(
      CategoryHasNoLabelsError,
    );
    expect(() => assertMainLabelAllowed(null, [], undefined)).not.toThrow();
  });

  test("the refusals are 400s with a Bulgarian message", () => {
    for (const run of [
      () => assertMainLabelAllowed(cat, [design], null),
      () => assertMainLabelAllowed(cat, [design], L_ROBOT),
      () => assertMainLabelAllowed(cat, [], L_DESIGN),
    ]) {
      let error: { status: number; message: string } | undefined;
      try {
        run();
      } catch (e) {
        error = e as { status: number; message: string };
      }
      expect(error?.status).toBe(400);
      expect(error?.message).toMatch(/[а-я]/);
    }
  });
});

describe("saving a category's labels", () => {
  function run(
    rows: CategoryLabel[],
    labels: { id?: string; name: string }[],
    used: string[] = [],
  ) {
    const repo = labelsOf(rows);
    return {
      repo,
      saved: setCategoryLabelsFn(
        { categoryId: GAME, input: { labels } },
        {
          categoryRepository: { get: async (id) => categories.find((c) => c.id === id) ?? null },
          categoryLabelRepository: repo,
          participationRepository: participationsUsing(
            used.map((categoryLabelId) => ({ categoryLabelId })),
          ),
        },
      ),
    };
  }

  test("adds, renames, reorders and removes in one save, matching by id", async () => {
    const { saved, repo } = run(
      [design, concept],
      [{ name: "Звук" }, { id: L_CONCEPT, name: "Идея" }],
    );
    const result = (await saved)!;
    expect(result.map((l) => [l.name, l.sortOrder])).toEqual([
      ["Звук", 0],
      ["Идея", 1],
    ]);
    // The renamed label keeps its id; the removed one is gone.
    expect(result[1]!.id).toBe(L_CONCEPT);
    expect(repo.rows.map((r) => r.id)).not.toContain(L_DESIGN);
  });

  test("names are trimmed", async () => {
    const result = (await run([], [{ name: "  Дизайн  " }]).saved)!;
    expect(result[0]!.name).toBe("Дизайн");
    expect(
      setCategoryLabelsBodySchema.safeParse({ labels: [{ name: "   " }] }).success,
    ).toBe(false);
  });

  test("two labels may swap names in one save", async () => {
    const { saved } = run(
      [design, concept],
      [
        { id: L_DESIGN, name: "Концепция" },
        { id: L_CONCEPT, name: "Дизайн" },
      ],
    );
    expect((await saved)!.map((l) => [l.id, l.name])).toEqual([
      [L_DESIGN, "Концепция"],
      [L_CONCEPT, "Дизайн"],
    ]);
  });

  test("a name may repeat nowhere in the category, whatever its case", async () => {
    await expect(
      run([], [{ name: "Дизайн" }, { name: " дизайн" }]).saved,
    ).rejects.toBeInstanceOf(InvalidCategoryLabelsError);
  });

  test("an id that is not this category's is refused", async () => {
    await expect(
      run([design], [{ id: L_ROBOT, name: "Х" }]).saved,
    ).rejects.toBeInstanceOf(InvalidCategoryLabelsError);
    await expect(
      run([design], [{ id: L_DESIGN, name: "А" }, { id: L_DESIGN, name: "Б" }]).saved,
    ).rejects.toBeInstanceOf(InvalidCategoryLabelsError);
  });

  test("a label someone chose cannot be removed (409), and nothing is saved", async () => {
    const { saved, repo } = run(
      [design, concept],
      [{ id: L_DESIGN, name: "Нов" }],
      [L_CONCEPT],
    );
    const error = await saved.catch((e) => e);
    expect(error).toBeInstanceOf(CategoryLabelInUseError);
    expect(error.status).toBe(409);
    expect(error.message).toContain("Концепция");
    // The unused one is not removed before the refusal either.
    expect(repo.rows.map((r) => r.id).sort()).toEqual([L_DESIGN, L_CONCEPT]);
    expect(repo.rows.find((r) => r.id === L_DESIGN)!.name).toBe("Дизайн");
  });

  test("a label in use can still be renamed and moved", async () => {
    const { saved } = run(
      [design, concept],
      [{ id: L_CONCEPT, name: "Идея" }, { id: L_DESIGN, name: "Дизайн" }],
      [L_CONCEPT],
    );
    expect((await saved)!.map((l) => l.name)).toEqual(["Идея", "Дизайн"]);
  });

  test("an empty list removes unused labels; an unknown category is null", async () => {
    expect(await run([design], []).saved).toEqual([]);
    const repo = labelsOf([]);
    expect(
      await setCategoryLabelsFn(
        { categoryId: "missing", input: { labels: [] } },
        {
          categoryRepository: { get: async () => null },
          categoryLabelRepository: repo,
          participationRepository: participationsUsing([]),
        },
      ),
    ).toBeNull();
  });
});

describe("categories carry their labels", () => {
  test("ordered, in one batched read, none for a category without", async () => {
    let reads = 0;
    const repo = labelsOf([concept, design, robot]);
    const batched = {
      ...repo,
      listByCategories: async (ids: string[]) => {
        reads++;
        return repo.listByCategories(ids);
      },
    };
    const loaded = await loadCriteriaForCategoriesFn(categories, {
      criterionRepository: { getAll: async () => [] } as never,
      categoryLabelRepository: batched,
    });
    expect(reads).toBe(1);
    expect(loaded.map((c) => c.labels.map((l) => l.name))).toEqual([
      ["Дизайн", "Концепция"],
      ["Начинаещи"],
      [],
    ]);
    expect(loaded[0]!.labels[0]).toEqual({ id: L_DESIGN, name: "Дизайн", sortOrder: 0 });
  });
});

describe("copying labels", () => {
  test("matched by name: kept ids, source order, missing ones added", async () => {
    const target = "target-game";
    const old = labelRow(target, "Концепция", { id: "t-concept", sortOrder: 5 });
    const repo = labelsOf([design, concept, old]);
    const added = await copyCategoryLabelsFn(
      { sourceCategoryId: GAME, targetCategoryId: target },
      { categoryLabelRepository: repo, participationRepository: participationsUsing([]) },
    );
    expect(added).toBe(1);
    const copy = await repo.listByCategory(target);
    expect(copy.map((l) => l.name)).toEqual(["Дизайн", "Концепция"]);
    expect(copy.find((l) => l.name === "Концепция")!.id).toBe("t-concept");
  });

  test("a target label the source lacks goes, unless it is in use", async () => {
    const target = "target-game";
    const spare = labelRow(target, "Излишен", { id: "t-spare" });
    const used = labelRow(target, "Избран", { id: "t-used" });
    const repo = labelsOf([design, spare, used]);
    await copyCategoryLabelsFn(
      { sourceCategoryId: GAME, targetCategoryId: target },
      {
        categoryLabelRepository: repo,
        participationRepository: participationsUsing([{ categoryLabelId: "t-used" }]),
      },
    );
    expect((await repo.listByCategory(target)).map((l) => l.name)).toEqual([
      "Дизайн",
      "Избран",
    ]);
  });
});

describe("registration edits and labels", () => {
  const complete = {
    participationRole: "student",
    schoolId: "00000000-0000-4000-8000-000000000003",
    region: "София-град",
    settlement: "София",
    tshirtSize: "m",
    tshirtGender: "female",
    transportationType: "personal",
    transportationOptions: null,
    accommodationType: "personal",
    guardianType: "parent",
    parentName: "Мария Петрова",
    parentPhoneNumber: "0888123456",
    subcategoryId: "00000000-0000-4000-8000-0000000000aa",
    payment: null,
    logtoSubject: "user-1",
  };
  const mkWorld = (main: string | null, labelId: string | null = null) => {
    const w = world({
      registrations: [student("r1", main, [], { ...complete, grade: 8 } as never)],
      categories,
      labels: [design, concept, robot],
    });
    if (labelId) {
      void w.dependencies.participationRepository.updateMain("r1", {
        categoryLabelId: labelId,
      });
    }
    return w;
  };
  const staff = (w: ReturnType<typeof world>, input: Record<string, unknown>) =>
    updateRegistrationFn({ id: "r1", input } as never, {
      ...w.dependencies,
      transportOptionGroupRepository: { listByEvent: async () => [] },
      busAssignmentRepository: { deleteByRegistrations: async () => {} },
      roomAssignmentRepository: { deleteByRegistrations: async () => {} },
    } as never);
  const own = (w: ReturnType<typeof world>, input: Record<string, unknown>) =>
    updateMyRegistrationFn(
      { subject: "user-1", eventId: "event-1", input } as never,
      {
        ...w.dependencies,
        registrationRepository: {
          ...w.dependencies.registrationRepository,
          findBySubjectAndEvent: async () => w.registrations[0],
        },
        transportOptionGroupRepository: { listByEvent: async () => [] },
      } as never,
    );
  const main = (w: ReturnType<typeof world>) => mainParticipation(w.registrations[0]!);

  for (const [who, edit] of [
    ["staff", staff],
    ["the participant", own],
  ] as const) {
    describe(who, () => {
      test("moving to a category with labels needs a label of it", async () => {
        const w = mkWorld(NONE);
        await expect(edit(w, { categoryId: GAME })).rejects.toBeInstanceOf(
          CategoryLabelRequiredError,
        );
        await expect(
          edit(w, { categoryId: GAME, categoryLabelId: L_ROBOT }),
        ).rejects.toBeInstanceOf(ForeignCategoryLabelError);
        expect(main(w).categoryId).toBe(NONE);

        await edit(w, { categoryId: GAME, categoryLabelId: L_DESIGN });
        expect(main(w)).toMatchObject({ categoryId: GAME, categoryLabelId: L_DESIGN });
      });

      test("changing the category drops the old label unless a new one is given", async () => {
        const w = mkWorld(GAME, L_DESIGN);
        await expect(edit(w, { categoryId: OTHER })).rejects.toBeInstanceOf(
          CategoryLabelRequiredError,
        );
        await edit(w, { categoryId: OTHER, categoryLabelId: L_ROBOT });
        expect(main(w).categoryLabelId).toBe(L_ROBOT);
        await edit(w, { categoryId: NONE });
        expect(main(w)).toMatchObject({ categoryId: NONE, categoryLabelId: null });
      });

      test("the label alone can change inside the category", async () => {
        const w = mkWorld(GAME, L_DESIGN);
        await edit(w, { categoryLabelId: L_CONCEPT });
        expect(main(w).categoryLabelId).toBe(L_CONCEPT);
        await expect(edit(w, { categoryLabelId: null })).rejects.toBeInstanceOf(
          CategoryLabelRequiredError,
        );
        await expect(edit(w, { categoryLabelId: L_ROBOT })).rejects.toBeInstanceOf(
          ForeignCategoryLabelError,
        );
        expect(main(w).categoryLabelId).toBe(L_CONCEPT);
      });

      test("a label cannot go on a category that has none", async () => {
        const w = mkWorld(NONE);
        await expect(edit(w, { categoryLabelId: L_DESIGN })).rejects.toBeInstanceOf(
          CategoryHasNoLabelsError,
        );
      });

      test("an edit touching neither category nor label is not blamed for labels added later", async () => {
        const w = mkWorld(GAME); // registered before the category had labels
        await edit(w, { tshirtSize: "l" });
        await edit(w, { categoryId: GAME, tshirtSize: "xl" });
        expect(main(w)).toMatchObject({ categoryId: GAME, categoryLabelId: null });
      });
    });
  }
});

describe("self-registration and labels", () => {
  const SCHOOL = "00000000-0000-4000-8000-000000000003";
  const form = {
    participationRole: "student",
    schoolId: SCHOOL,
    region: "София-град",
    settlement: "София",
    tshirtSize: "m",
    tshirtGender: "female",
    transportationType: "personal",
    accommodationType: "personal",
  };
  function register(extra: Record<string, unknown>) {
    const created: Record<string, unknown>[] = [];
    const result = createRegistrationFn(
      {
        subject: "u1",
        eventId: "e1",
        form: { ...form, ...extra } as never,
        now: new Date("2026-09-10T12:00:00Z"),
      },
      {
        eventRepository: {
          get: async () => ({ id: "e1", status: "open", registrationOpensAt: null, registrationClosesAt: null }),
        },
        registrationRepository: {
          findBySubjectAndEvent: async () => null,
          findAdminCancelledBySubjectAndEvent: async () => null,
          create: async (data: Record<string, unknown>) => {
            created.push(data);
            return { id: "r", ...data };
          },
        },
        categoryRepository: {
          get: async (id: string) => categories.find((c) => c.id === id) ?? null,
        },
        categoryLabelRepository: labelsOf([design, concept, robot]),
        participantRepository: { ensureCode: async () => "12345" },
        transportOptionGroupRepository: { listByEvent: async () => [] },
      } as never,
    );
    return { result, created };
  }

  test("a category with labels needs one, and it is stored on the main participation", async () => {
    const missing = register({ categoryId: GAME });
    await expect(missing.result).rejects.toBeInstanceOf(CategoryLabelRequiredError);
    expect(missing.created).toHaveLength(0);

    const ok = register({ categoryId: GAME, categoryLabelId: L_CONCEPT });
    await ok.result;
    expect(ok.created[0]).toMatchObject({
      mainParticipation: { categoryId: GAME, categoryLabelId: L_CONCEPT },
    });
    expect(ok.created[0]).not.toHaveProperty("categoryLabelId");
  });

  test("a label of another category, or on a category without labels, is refused", async () => {
    await expect(
      register({ categoryId: GAME, categoryLabelId: L_ROBOT }).result,
    ).rejects.toBeInstanceOf(ForeignCategoryLabelError);
    await expect(
      register({ categoryId: NONE, categoryLabelId: L_DESIGN }).result,
    ).rejects.toBeInstanceOf(CategoryHasNoLabelsError);
    await expect(
      register({ categoryLabelId: L_DESIGN }).result,
    ).rejects.toBeInstanceOf(CategoryHasNoLabelsError);
  });

  test("a category without labels is registered with none", async () => {
    const ok = register({ categoryId: NONE });
    await ok.result;
    expect(ok.created[0]).toMatchObject({
      mainParticipation: { categoryId: NONE, categoryLabelId: null },
    });
  });
});
