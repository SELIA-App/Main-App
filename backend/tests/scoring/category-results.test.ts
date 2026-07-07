import { describe, expect, test } from "bun:test";
import {
  getCategoryResultsFn,
  getSubcategoryResultsFn,
  SubcategoryNotFoundError,
} from "../../src/app/scoring/getCategoryResultsFn";
import type {
  CategoryRepository,
  Criterion,
  CriterionRepository,
  EventScoringConfig,
  EventScoringConfigRepository,
  Registration,
  RegistrationRepository,
  Score,
  ScoreRepository,
  Subcategory,
  SubcategoryRepository,
} from "../../src/core";

const reg = (id: string, categoryId: string, subcategoryId: string | null) =>
  ({ id, eventId: "e1", categoryId, subcategoryId } as unknown as Registration);

const crit = (id: string, subcategoryId: string | null) =>
  ({
    id,
    eventId: "e1",
    categoryId: "cat",
    subcategoryId,
    phaseId: null,
    name: id,
    maxPoints: 10,
    isAutomatic: false,
    position: 0,
  }) as unknown as Criterion;

const score = (registrationId: string, criterionId: string, jury: string, value: number) =>
  ({
    id: `${registrationId}-${criterionId}-${jury}`,
    registrationId,
    criterionId,
    jurySubject: jury,
    value,
    isFinished: true,
    source: "jury",
  }) as unknown as Score;

function makeDeps(opts: {
  registrations: Registration[];
  criteria: Criterion[];
  scores: Score[];
  subcategories?: Record<string, Subcategory>;
}) {
  return {
    registrationRepository: {
      listByEvent: async () => opts.registrations,
    } as unknown as RegistrationRepository,
    categoryRepository: {
      get: async () => null,
    } as unknown as CategoryRepository,
    criterionRepository: {
      listByEventCategory: async () => opts.criteria,
    } as unknown as CriterionRepository,
    scoreRepository: {
      listByRegistrationIds: async (ids: string[]) =>
        opts.scores.filter((s) => ids.includes(s.registrationId)),
    } as unknown as ScoreRepository,
    eventScoringConfigRepository: {
      findScope: async () =>
        ({ maxExaminers: 1, topN: null } as unknown as EventScoringConfig),
    } as unknown as EventScoringConfigRepository,
    subcategoryRepository: {
      get: async (id: string) => opts.subcategories?.[id] ?? null,
    } as unknown as SubcategoryRepository,
  };
}

describe("category results", () => {
  test("ranks category participants and excludes other categories", async () => {
    const deps = makeDeps({
      registrations: [
        reg("r1", "cat", null),
        reg("r2", "cat", "sub"),
        reg("r3", "other", null),
      ],
      criteria: [crit("cc1", null), crit("cs1", "sub")],
      scores: [score("r1", "cc1", "j1", 8)],
    });

    const { criteria, results } = await getCategoryResultsFn(
      { eventId: "e1", categoryId: "cat" },
      deps,
    );

    // Category-level criteria only.
    expect(criteria.map((c) => c.id)).toEqual(["cc1"]);
    // r1 and r2 are in the category; r3 is excluded entirely.
    expect(results.participants.map((p) => p.registrationId).sort()).toEqual([
      "r1",
      "r2",
    ]);
    // r1 is official (1 examiner finished); r2 has no category scores -> pending.
    expect(results.ranking.map((p) => p.registrationId)).toEqual(["r1"]);
    expect(results.ranking[0].total).toBe(8);
    expect(results.ranking[0].rank).toBe(1);
  });

  test("subcategory results resolve the category and use subcategory criteria", async () => {
    const deps = makeDeps({
      registrations: [reg("r1", "cat", null), reg("r2", "cat", "sub")],
      criteria: [crit("cc1", null), crit("cs1", "sub")],
      scores: [score("r2", "cs1", "j1", 9)],
      subcategories: {
        sub: { id: "sub", categoryId: "cat" } as unknown as Subcategory,
      },
    });

    const { scope, criteria, results } = await getSubcategoryResultsFn(
      { eventId: "e1", subcategoryId: "sub" },
      deps,
    );

    expect(scope.categoryId).toBe("cat");
    expect(criteria.map((c) => c.id)).toEqual(["cs1"]); // subcategory criteria
    expect(results.participants.map((p) => p.registrationId)).toEqual(["r2"]);
    expect(results.ranking[0].total).toBe(9);
  });

  test("throws for an unknown subcategory", async () => {
    const deps = makeDeps({ registrations: [], criteria: [], scores: [] });
    await expect(
      getSubcategoryResultsFn({ eventId: "e1", subcategoryId: "nope" }, deps),
    ).rejects.toBeInstanceOf(SubcategoryNotFoundError);
  });
});
