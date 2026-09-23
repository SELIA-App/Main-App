import { describe, expect, test } from "bun:test";
import { syncEventCategoryCriteriaFn } from "../../src/app/scoring/syncCriteriaFromTemplate";
import type {
  Category,
  CategoryRepository,
  Criterion,
  CriterionRepository,
  ScoreCriterion,
} from "../../src/core";

function makeDeps(templateCriteria: ScoreCriterion[] | null) {
  const store: Criterion[] = [];
  let seq = 0;
  const categoryRepository = {
    get: async () =>
      ({
        id: "cat",
        scoreTemplate: templateCriteria ? { criteria: templateCriteria } : null,
      }) as unknown as Category,
  } as unknown as CategoryRepository;

  const criterionRepository = {
    listByEventCategory: async () => store.slice(),
    create: async (input: Record<string, unknown>) => {
      const row = { id: `c${++seq}`, ...input } as unknown as Criterion;
      store.push(row);
      return row;
    },
    update: async (id: string, patch: Record<string, unknown>) => {
      const row = store.find((c) => c.id === id);
      if (row) Object.assign(row, patch);
      return row ?? null;
    },
    delete: async (id: string) => {
      const i = store.findIndex((c) => c.id === id);
      if (i >= 0) store.splice(i, 1);
    },
  } as unknown as CriterionRepository;

  return { store, deps: { categoryRepository, criterionRepository } };
}

const args = { eventId: "e1", categoryId: "cat" };

describe("syncEventCategoryCriteriaFn (scoreTemplate -> criteria bridge)", () => {
  test("creates criteria from the template, mapping computed->isAutomatic", async () => {
    const { store, deps } = makeDeps([
      { label: "Idea", maxPoints: 10, computed: false },
      { label: "Auto", maxPoints: 30, computed: true },
    ]);
    const result = await syncEventCategoryCriteriaFn(args, deps);
    expect(result).toHaveLength(2);
    const idea = store.find((c) => c.name === "Idea")!;
    const auto = store.find((c) => c.name === "Auto")!;
    expect(idea.isAutomatic).toBe(false);
    expect(idea.maxPoints).toBe(10);
    expect(auto.isAutomatic).toBe(true);
  });

  test("updates points/flag by label and prunes removed criteria", async () => {
    const { store, deps } = makeDeps([
      { label: "Idea", maxPoints: 10, computed: false },
      { label: "Auto", maxPoints: 30, computed: true },
    ]);
    await syncEventCategoryCriteriaFn(args, deps);
    const ideaId = store.find((c) => c.name === "Idea")!.id;

    // New template: Idea reworded points, Auto removed, Craft added.
    deps.categoryRepository.get = (async () => ({
      id: "cat",
      scoreTemplate: {
        criteria: [
          { label: "Idea", maxPoints: 12, computed: false },
          { label: "Craft", maxPoints: 8, computed: false },
        ],
      },
    })) as unknown as CategoryRepository["get"];

    const result = await syncEventCategoryCriteriaFn(args, deps);
    expect(result.map((c) => c.name).sort()).toEqual(["Craft", "Idea"]);
    // Idea kept its row (id stable) with updated points; Auto pruned.
    const idea = store.find((c) => c.name === "Idea")!;
    expect(idea.id).toBe(ideaId);
    expect(idea.maxPoints).toBe(12);
    expect(store.find((c) => c.name === "Auto")).toBeUndefined();
  });

  test("leaves criteria untouched when the category has no template", async () => {
    const { store, deps } = makeDeps(null);
    // Seed a row directly; a null template must not wipe it.
    await (deps.criterionRepository.create as (i: object) => Promise<unknown>)({
      eventId: "e1",
      categoryId: "cat",
      name: "Manual",
      maxPoints: 5,
      isAutomatic: false,
    });
    const result = await syncEventCategoryCriteriaFn(args, deps);
    expect(result).toHaveLength(1);
    expect(store).toHaveLength(1);
  });

  test("rejects removing a criterion that has scores", async () => {
    const { store, deps } = makeDeps([
      { label: "Idea", maxPoints: 10, computed: false },
      { label: "Auto", maxPoints: 30, computed: true },
    ]);
    await syncEventCategoryCriteriaFn(args, deps);

    // Provide a scoreRepository that reports scores for the criterion
    const autoCriterion = store.find((c) => c.name === "Auto")!;
    (deps as any).scoreRepository = {
      getAll: async () => [{ id: "score-1", criterionId: autoCriterion.id }],
    };

    // New template removing Auto
    deps.categoryRepository.get = (async () => ({
      id: "cat",
      scoreTemplate: {
        criteria: [{ label: "Idea", maxPoints: 10, computed: false }],
      },
    })) as unknown as CategoryRepository["get"];

    await expect(syncEventCategoryCriteriaFn(args, deps)).rejects.toThrow(
      "Критерият \"Auto\" има въведени оценки и не може да бъде премахнат",
    );
  });

  test("rejects modifying maxPoints on a criterion that has scores", async () => {
    const { store, deps } = makeDeps([
      { label: "Idea", maxPoints: 10, computed: false },
    ]);
    await syncEventCategoryCriteriaFn(args, deps);

    const ideaCriterion = store.find((c) => c.name === "Idea")!;
    (deps as any).scoreRepository = {
      getAll: async () => [{ id: "score-1", criterionId: ideaCriterion.id }],
    };

    // New template changing Idea maxPoints from 10 to 20
    deps.categoryRepository.get = (async () => ({
      id: "cat",
      scoreTemplate: {
        criteria: [{ label: "Idea", maxPoints: 20, computed: false }],
      },
    })) as unknown as CategoryRepository["get"];

    await expect(syncEventCategoryCriteriaFn(args, deps)).rejects.toThrow(
      "Критерият \"Idea\" има въведени оценки и точките му не могат да бъдат променяни",
    );
  });
});
