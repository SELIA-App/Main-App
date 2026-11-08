import { describe, expect, test } from "bun:test";
import {
  copyScoringConfigFn,
  ScoringSetupHasScoresError,
} from "../../src/app/scoring/copyScoringConfigFn";
import type {
  Category,
  CategoryRepository,
  Criterion,
  CriterionRepository,
  EventScoringConfig,
  EventScoringConfigRepository,
  Phase,
  PhaseRepository,
  RegistrationRepository,
  Score,
  ScoreRepository,
  Subcategory,
  SubcategoryRepository,
} from "../../src/core";
import { fakeCategoryLabelRepository, labelRow, participationsUsing } from "../support/category-labels";

const S = "event-source";
const T = "event-target";

function fakeRepo<TRow extends { id: string; eventId: string | null }>(
  prefix: string,
  seed: TRow[],
) {
  const rows: TRow[] = [...seed];
  let seq = 0;
  return {
    rows,
    listByEvent: async (eventId: string) =>
      rows.filter((r) => r.eventId === eventId),
    create: async (input: Record<string, unknown>) => {
      const row = {
        id: `${prefix}-${++seq}`,
        createdAt: new Date(),
        updatedAt: new Date(),
        ...input,
      } as unknown as TRow;
      rows.push(row);
      return row;
    },
    update: async (id: string, patch: Partial<TRow>) => {
      const row = rows.find((r) => r.id === id)!;
      Object.assign(row, patch);
      return row;
    },
    delete: async (id: string) => {
      rows.splice(rows.findIndex((r) => r.id === id), 1);
    },
    findScope: async (eventId: string, categoryId: string, subcategoryId: string | null) =>
      rows.find(
        (r) =>
          r.eventId === eventId &&
          (r as unknown as EventScoringConfig).categoryId === categoryId &&
          (r as unknown as EventScoringConfig).subcategoryId === subcategoryId,
      ) ?? null,
  };
}

function setup(scores: Score[] = [], labels = fakeCategoryLabelRepository([]), used: string[] = []) {
  // Each event owns its categories and grade groups, so the ids differ.
  const categories = [
    { id: "s-it", eventId: S, slug: "it", name: "ИТ" },
    { id: "s-art", eventId: S, slug: "art", name: "Изкуство" },
    { id: "t-it", eventId: T, slug: "it", name: "ИТ" },
  ] as Category[];
  const groups = [
    { id: "s-it-young", categoryId: "s-it", name: "5–7 клас" },
    { id: "t-it-young", categoryId: "t-it", name: "5–7 клас" },
  ] as Subcategory[];
  const phaseRepo = fakeRepo<Phase>("newphase", [
    { id: "p1", eventId: S, slug: "standard", name: "Standard", order: 0, topNOnly: false } as Phase,
    { id: "p2", eventId: S, slug: "top-n", name: "Top N", order: 1, topNOnly: true } as Phase,
    { id: "tp1", eventId: T, slug: "standard", name: "Old", order: 5, topNOnly: true } as Phase,
  ]);
  const criterionRepo = fakeRepo<Criterion>("newcrit", [
    { id: "c1", eventId: S, categoryId: "s-it", subcategoryId: null, phaseId: "p1", name: "Idea", maxPoints: 10, isAutomatic: false, position: 0 } as Criterion,
    { id: "c2", eventId: S, categoryId: "s-it", subcategoryId: "s-it-young", phaseId: "p2", name: "Final", maxPoints: 20, isAutomatic: false, position: 1 } as Criterion,
    { id: "c3", eventId: S, categoryId: "s-art", subcategoryId: null, phaseId: null, name: "Art", maxPoints: 30, isAutomatic: false, position: 0 } as Criterion,
    { id: "tc1", eventId: T, categoryId: "t-it", subcategoryId: null, phaseId: null, name: "Template", maxPoints: 5, isAutomatic: true, position: 0 } as Criterion,
  ]);
  const configRepo = fakeRepo<EventScoringConfig>("newcfg", [
    { id: "cfg1", eventId: S, categoryId: "s-it", subcategoryId: null, pointStep: 0.5, maxExaminers: 2, topN: 10 } as EventScoringConfig,
    { id: "cfg2", eventId: S, categoryId: "s-art", subcategoryId: null, pointStep: 1, maxExaminers: 3, topN: null } as EventScoringConfig,
  ]);

  const deps = {
    categoryRepository: {
      listByEvent: async (eventId: string) => categories.filter((c) => c.eventId === eventId),
    } as unknown as CategoryRepository,
    categoryLabelRepository: labels,
    participationRepository: participationsUsing(used.map((id) => ({ categoryLabelId: id }))),
    subcategoryRepository: {
      listByCategory: async (categoryId: string) => groups.filter((g) => g.categoryId === categoryId),
    } as unknown as SubcategoryRepository,
    phaseRepository: phaseRepo as unknown as PhaseRepository,
    criterionRepository: criterionRepo as unknown as CriterionRepository,
    eventScoringConfigRepository: configRepo as unknown as EventScoringConfigRepository,
    scoreRepository: {
      findOne: async () => scores[0] ?? null,
    } as unknown as ScoreRepository,
    registrationRepository: { listByEvent: async () => [] } as unknown as RegistrationRepository,
  };
  return { deps, phaseRepo, criterionRepo, configRepo };
}

describe("copyScoringConfigFn", () => {
  test("maps categories, grade groups and phases onto the target event", async () => {
    const { deps, phaseRepo, criterionRepo, configRepo } = setup();

    const result = await copyScoringConfigFn({ sourceEventId: S, targetEventId: T }, deps);

    expect(result).toEqual({ phases: 2, criteria: 2, configs: 1, skippedCategories: ["Изкуство"], skippedRequirements: [] });

    // An existing phase with the same slug is reused and updated, not duplicated.
    const targetPhases = phaseRepo.rows.filter((r) => r.eventId === T);
    expect(targetPhases).toHaveLength(2);
    const standard = targetPhases.find((p) => p.slug === "standard")!;
    expect(standard).toMatchObject({ id: "tp1", name: "Standard", order: 0, topNOnly: false });
    const topN = targetPhases.find((p) => p.slug === "top-n")!;

    // The target category's criteria are replaced, pointing at target ids.
    const targetCriteria = criterionRepo.rows.filter((r) => r.eventId === T);
    expect(targetCriteria.map((c) => c.name)).toEqual(["Idea", "Final"]);
    expect(targetCriteria[0]).toMatchObject({ categoryId: "t-it", subcategoryId: null, phaseId: "tp1" });
    expect(targetCriteria[1]).toMatchObject({ categoryId: "t-it", subcategoryId: "t-it-young", phaseId: topN.id });

    const targetConfigs = configRepo.rows.filter((r) => r.eventId === T);
    expect(targetConfigs).toHaveLength(1);
    expect(targetConfigs[0]).toMatchObject({ categoryId: "t-it", pointStep: 0.5, maxExaminers: 2, topN: 10 });
  });

  test("refuses once the target event has scores", async () => {
    const { deps, criterionRepo } = setup([{ id: "score-1" } as Score]);

    await expect(
      copyScoringConfigFn({ sourceEventId: S, targetEventId: T }, deps),
    ).rejects.toBeInstanceOf(ScoringSetupHasScoresError);
    expect(criterionRepo.rows.find((c) => c.id === "tc1")).toBeDefined();
  });
});

describe("copyScoringConfigFn: labels", () => {
  test("a matched category gets the source's labels by name; one in use is never deleted", async () => {
    const labels = fakeCategoryLabelRepository([
      labelRow("s-it", "Дизайн", { id: "s-design", sortOrder: 0 }),
      labelRow("s-it", "Концепция", { id: "s-concept", sortOrder: 1 }),
      labelRow("t-it", "Концепция", { id: "t-concept", sortOrder: 7 }),
      labelRow("t-it", "Стар", { id: "t-old", sortOrder: 0 }),
      labelRow("t-it", "Избран", { id: "t-used", sortOrder: 2 }),
      // The category with no counterpart in the target is not copied anywhere.
      labelRow("s-art", "Акварел", { id: "s-water" }),
    ]);
    const { deps } = setup([], labels, ["t-used"]);

    await copyScoringConfigFn({ sourceEventId: S, targetEventId: T }, deps);

    const target = await labels.listByCategory("t-it");
    expect(target.map((l) => l.name)).toEqual(["Дизайн", "Концепция", "Избран"]);
    // The label that was already there keeps its id, so the choices on it stay.
    expect(target.find((l) => l.name === "Концепция")!.id).toBe("t-concept");
    expect(target.some((l) => l.id === "t-old")).toBe(false);
    expect(labels.rows.some((l) => l.name === "Акварел" && l.categoryId !== "s-art")).toBe(false);
  });
});
