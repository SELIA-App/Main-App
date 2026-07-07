import { describe, expect, test } from "bun:test";
import { computeCategoryResults } from "../../src/app/scoring/computeCategoryResults";
import type { EngineCriterion, EngineScore } from "../../src/core";

const crit = (
  id: string,
  opts: Partial<Omit<EngineCriterion, "id">> = {},
): EngineCriterion => ({
  id,
  phaseId: opts.phaseId ?? null,
  isAutomatic: opts.isAutomatic ?? false,
});

const jury = (
  registrationId: string,
  jurySubject: string,
  criterionId: string,
  value: number,
  isFinished = true,
): EngineScore => ({
  registrationId,
  jurySubject,
  criterionId,
  value,
  isFinished,
  source: "jury",
});

const external = (
  registrationId: string,
  criterionId: string,
  value: number,
): EngineScore => ({
  registrationId,
  jurySubject: "system",
  criterionId,
  value,
  isFinished: true,
  source: "automatic",
});

describe("computeCategoryResults", () => {
  test("averages each criterion over jury and sums to the jury total", () => {
    const { participants } = computeCategoryResults({
      registrationIds: ["r1"],
      criteria: [crit("c1"), crit("c2")],
      scores: [
        jury("r1", "j1", "c1", 8),
        jury("r1", "j1", "c2", 6),
        jury("r1", "j2", "c1", 6),
        jury("r1", "j2", "c2", 4),
      ],
      maxExaminers: 2,
    });

    const r1 = participants[0];
    expect(r1.criteriaAverages).toEqual({ c1: 7, c2: 5 });
    expect(r1.juryTotal).toBe(12);
    expect(r1.total).toBe(12);
    expect(r1.eligibleJuryCount).toBe(2);
    expect(r1.status).toBe("official");
    expect(r1.rank).toBe(1);
  });

  test("only jury who finished ALL criteria count toward the average", () => {
    const { participants } = computeCategoryResults({
      registrationIds: ["r1"],
      criteria: [crit("c1"), crit("c2")],
      scores: [
        jury("r1", "j1", "c1", 8),
        jury("r1", "j1", "c2", 6),
        jury("r1", "j2", "c1", 2), // j2 never scored c2 -> not eligible
      ],
      maxExaminers: 1,
    });

    const r1 = participants[0];
    expect(r1.eligibleJuryCount).toBe(1);
    // j2's c1=2 is excluded; average is j1's value alone.
    expect(r1.criteriaAverages).toEqual({ c1: 8, c2: 6 });
    expect(r1.total).toBe(14);
  });

  test("stays pending below maxExaminers and is excluded from ranking", () => {
    const { participants, ranking } = computeCategoryResults({
      registrationIds: ["r1"],
      criteria: [crit("c1")],
      scores: [jury("r1", "j1", "c1", 9)],
      maxExaminers: 2,
    });

    expect(participants[0].status).toBe("pending");
    expect(participants[0].rank).toBeNull();
    expect(ranking).toHaveLength(0);
  });

  test("ignores unfinished scores", () => {
    const { participants } = computeCategoryResults({
      registrationIds: ["r1"],
      criteria: [crit("c1"), crit("c2")],
      scores: [
        jury("r1", "j1", "c1", 8),
        jury("r1", "j1", "c2", 6, false), // unfinished -> j1 not eligible
      ],
      maxExaminers: 1,
    });

    expect(participants[0].eligibleJuryCount).toBe(0);
    expect(participants[0].status).toBe("pending");
  });

  test("adds the external total and rounds to 2 dp", () => {
    const { participants } = computeCategoryResults({
      registrationIds: ["r1"],
      criteria: [crit("c1"), crit("auto", { isAutomatic: true })],
      scores: [
        jury("r1", "j1", "c1", 3.333),
        jury("r1", "j2", "c1", 3.333),
        jury("r1", "j3", "c1", 3.333),
        external("r1", "auto", 25),
      ],
      maxExaminers: 3,
    });

    const r1 = participants[0];
    expect(r1.juryTotal).toBe(3.33);
    expect(r1.externalTotal).toBe(25);
    expect(r1.total).toBe(28.33);
  });

  test("dense-ranks official participants with shared ranks on ties", () => {
    const scores: EngineScore[] = [
      jury("r1", "j1", "c1", 30),
      jury("r2", "j1", "c1", 30),
      jury("r3", "j1", "c1", 20),
    ];
    const { ranking } = computeCategoryResults({
      registrationIds: ["r1", "r2", "r3"],
      criteria: [crit("c1")],
      scores,
      maxExaminers: 1,
    });

    const rankOf = (id: string) =>
      ranking.find((p) => p.registrationId === id)?.rank;
    expect(rankOf("r1")).toBe(1);
    expect(rankOf("r2")).toBe(1);
    expect(rankOf("r3")).toBe(2);
  });

  test("top-N is tie-inclusive", () => {
    const scores: EngineScore[] = [
      jury("r1", "j1", "c1", 30),
      jury("r2", "j1", "c1", 30),
      jury("r3", "j1", "c1", 20),
      jury("r4", "j1", "c1", 10),
    ];
    const base = {
      registrationIds: ["r1", "r2", "r3", "r4"],
      criteria: [crit("c1")],
      scores,
      maxExaminers: 1,
    };

    const two = computeCategoryResults({ ...base, topN: 2 });
    expect(two.topNRegistrationIds.sort()).toEqual(["r1", "r2"]);

    const three = computeCategoryResults({ ...base, topN: 3 });
    expect(three.topNRegistrationIds.sort()).toEqual(["r1", "r2", "r3"]);
  });

  test("reports duplicate positive totals among official participants", () => {
    const { duplicateTotalGroups } = computeCategoryResults({
      registrationIds: ["r1", "r2", "r3"],
      criteria: [crit("c1")],
      scores: [
        jury("r1", "j1", "c1", 30),
        jury("r2", "j1", "c1", 30),
        jury("r3", "j1", "c1", 20),
      ],
      maxExaminers: 1,
    });

    expect(duplicateTotalGroups).toHaveLength(1);
    expect(duplicateTotalGroups[0].total).toBe(30);
    expect(duplicateTotalGroups[0].registrationIds.sort()).toEqual(["r1", "r2"]);
  });

  test("buckets jury averages by phase", () => {
    const { participants } = computeCategoryResults({
      registrationIds: ["r1"],
      criteria: [
        crit("c1", { phaseId: "p1" }),
        crit("c2", { phaseId: "p2" }),
      ],
      scores: [jury("r1", "j1", "c1", 7), jury("r1", "j1", "c2", 5)],
      maxExaminers: 1,
    });

    expect(participants[0].phaseTotals).toEqual({ p1: 7, p2: 5 });
  });

  test("automatic-only scope is official once every automatic criterion is scored", () => {
    const { participants } = computeCategoryResults({
      registrationIds: ["r1", "r2"],
      criteria: [crit("auto", { isAutomatic: true })],
      scores: [external("r1", "auto", 42)],
      maxExaminers: 0,
    });

    const r1 = participants.find((p) => p.registrationId === "r1")!;
    const r2 = participants.find((p) => p.registrationId === "r2")!;
    expect(r1.status).toBe("official");
    expect(r1.total).toBe(42);
    expect(r2.status).toBe("pending"); // no external score yet
  });
});
