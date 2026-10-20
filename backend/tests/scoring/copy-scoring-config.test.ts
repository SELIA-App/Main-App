import { describe, expect, test } from "bun:test";
import { copyScoringConfigFn } from "../../src/app/scoring/copyScoringConfigFn";
import type {
  Criterion,
  CriterionRepository,
  EventScoringConfig,
  EventScoringConfigRepository,
  Phase,
  PhaseRepository,
} from "../../src/core";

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
  };
}

describe("copyScoringConfigFn", () => {
  test("clones phases, criteria and configs, remapping phase ids", async () => {
    const phaseRepo = fakeRepo<Phase>("newphase", [
      { id: "p1", eventId: S, slug: "standard", name: "Standard", order: 0, topNOnly: false } as Phase,
      { id: "p2", eventId: S, slug: "top-n", name: "Top N", order: 1, topNOnly: true } as Phase,
    ]);
    const criterionRepo = fakeRepo<Criterion>("newcrit", [
      { id: "c1", eventId: S, categoryId: "cat", subcategoryId: null, phaseId: "p1", name: "Idea", maxPoints: 10, isAutomatic: false, position: 0 } as Criterion,
      { id: "c2", eventId: S, categoryId: "cat", subcategoryId: null, phaseId: "p2", name: "Final", maxPoints: 20, isAutomatic: false, position: 1 } as Criterion,
      { id: "c3", eventId: S, categoryId: "cat", subcategoryId: null, phaseId: null, name: "Auto", maxPoints: 30, isAutomatic: true, position: 2 } as Criterion,
    ]);
    const configRepo = fakeRepo<EventScoringConfig>("newcfg", [
      { id: "cfg1", eventId: S, categoryId: "cat", subcategoryId: null, pointStep: 0.5, maxExaminers: 2, topN: 10 } as EventScoringConfig,
    ]);

    const result = await copyScoringConfigFn(
      { sourceEventId: S, targetEventId: T },
      {
        phaseRepository: phaseRepo as unknown as PhaseRepository,
        criterionRepository: criterionRepo as unknown as CriterionRepository,
        eventScoringConfigRepository:
          configRepo as unknown as EventScoringConfigRepository,
      },
    );

    expect(result).toEqual({ phases: 2, criteria: 3, configs: 1 });

    const targetPhases = phaseRepo.rows.filter((r) => r.eventId === T);
    const targetCriteria = criterionRepo.rows.filter((r) => r.eventId === T);
    const targetConfigs = configRepo.rows.filter((r) => r.eventId === T);
    expect(targetPhases).toHaveLength(2);
    expect(targetCriteria).toHaveLength(3);
    expect(targetConfigs).toHaveLength(1);

    // Phase ids are freshly minted, not carried over from the source.
    const newStandard = targetPhases.find((p) => p.slug === "standard")!;
    expect(newStandard.id).not.toBe("p1");
    expect(newStandard.topNOnly).toBe(false);
    expect(targetPhases.find((p) => p.slug === "top-n")?.topNOnly).toBe(true);

    // Criterion phaseId is remapped to the new phase; category id is preserved.
    const copiedIdea = targetCriteria.find((c) => c.name === "Idea")!;
    expect(copiedIdea.phaseId).toBe(newStandard.id);
    expect(copiedIdea.categoryId).toBe("cat");

    // Null-phase criterion stays null.
    const copiedAuto = targetCriteria.find((c) => c.name === "Auto")!;
    expect(copiedAuto.phaseId).toBeNull();
    expect(copiedAuto.isAutomatic).toBe(true);
  });
});
