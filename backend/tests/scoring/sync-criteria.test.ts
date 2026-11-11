import { describe, expect, test } from "bun:test";
import {
  CriterionInvalidError,
  syncCriteriaFn,
} from "../../src/app/scoring/syncCriteria";
import {
  CriterionNameTakenError,
  type CategoryRepository,
  type Criterion,
  type CriterionRepository,
  type Phase,
  type PhaseRepository,
} from "../../src/core";

const ESSAY = "11111111-1111-4111-8111-111111111111";
const TEST = "22222222-2222-4222-8222-222222222222";
const OTHER_EVENT_PHASE = "33333333-3333-4333-8333-333333333333";

function makeDeps(initial: Criterion[] = []) {
  const rows = [...initial];
  let seq = 0;
  const criterionRepository = {
    listByEventCategory: async () => [...rows].sort((a, b) => a.position - b.position),
    create: async (input: Omit<Criterion, "id" | "createdAt" | "updatedAt">) => {
      const row = { ...input, id: `c${++seq}` } as Criterion;
      rows.push(row);
      return row;
    },
    update: async (id: string, patch: Partial<Criterion>) => {
      const row = rows.find((r) => r.id === id)!;
      Object.assign(row, patch);
      return row;
    },
    delete: async (id: string) => {
      rows.splice(rows.findIndex((r) => r.id === id), 1);
    },
  };
  return {
    rows,
    deps: {
      categoryRepository: {} as CategoryRepository,
      criterionRepository: criterionRepository as unknown as CriterionRepository,
      phaseRepository: {
        listByEvent: async () => [{ id: ESSAY }, { id: TEST }] as Phase[],
      } as unknown as PhaseRepository,
    },
  };
}

describe("syncCriteriaFn", () => {
  test("rejects the same name in two phases of one category", async () => {
    const { rows, deps } = makeDeps();
    const run = syncCriteriaFn(
      {
        eventId: "e1",
        categoryId: "cat",
        criteria: [
          { label: "Граматика", maxPoints: 10, computed: false, phaseId: ESSAY },
          { label: " граматика ", maxPoints: 20, computed: false, phaseId: TEST },
        ],
      },
      deps,
    );
    await expect(run).rejects.toBeInstanceOf(CriterionNameTakenError);
    expect(rows).toEqual([]);
  });

  test("moving a criterion to another phase replaces it", async () => {
    const { rows, deps } = makeDeps([
      {
        id: "old",
        eventId: "e1",
        categoryId: "cat",
        subcategoryId: null,
        phaseId: ESSAY,
        name: "Идея",
        maxPoints: 10,
        isAutomatic: false,
        position: 0,
      } as Criterion,
    ]);
    await syncCriteriaFn(
      {
        eventId: "e1",
        categoryId: "cat",
        criteria: [{ label: "Идея", maxPoints: 10, computed: false, phaseId: TEST }],
      },
      deps,
    );
    expect(rows.map((r) => [r.id, r.phaseId])).toEqual([["c1", TEST]]);
  });

  test("rejects a repeated label within one phase", async () => {
    const { deps } = makeDeps();
    await expect(
      syncCriteriaFn(
        {
          eventId: "e1",
          categoryId: "cat",
          criteria: [
            { label: "Идея", maxPoints: 10, computed: false, phaseId: null },
            { label: "Идея", maxPoints: 5, computed: false, phaseId: null },
          ],
        },
        deps,
      ),
    ).rejects.toBeInstanceOf(CriterionNameTakenError);
  });

  test("rejects a phase from another event, and any phase on a template", async () => {
    const { deps } = makeDeps();
    const criteria = [
      { label: "Идея", maxPoints: 10, computed: false, phaseId: OTHER_EVENT_PHASE },
    ];
    await expect(
      syncCriteriaFn({ eventId: "e1", categoryId: "cat", criteria }, deps),
    ).rejects.toBeInstanceOf(CriterionInvalidError);
    await expect(
      syncCriteriaFn(
        { eventId: null, categoryId: "cat", criteria: [{ ...criteria[0], phaseId: ESSAY }] },
        deps,
      ),
    ).rejects.toBeInstanceOf(CriterionInvalidError);
  });
});
