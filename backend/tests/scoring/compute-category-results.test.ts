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

  test("places skip after a tie (1, 1, 3)", () => {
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
    // Standard competition ranking: the place after a tie is skipped.
    expect(rankOf("r3")).toBe(3);
  });

  test("in a group category places count groups, not members", () => {
    const scores: EngineScore[] = [
      ...["a1", "a2", "a3"].map((r) => jury(r, "j1", "c1", 30)),
      ...["b1", "b2"].map((r) => jury(r, "j1", "c1", 30)),
      jury("c1x", "j1", "c1", 20),
    ];
    const ids = ["a1", "a2", "a3", "b1", "b2", "c1x"];
    const { ranking } = computeCategoryResults({
      registrationIds: ids,
      criteria: [crit("c1")],
      scores,
      maxExaminers: 1,
      groupOf: { a1: "A", a2: "A", a3: "A", b1: "B", b2: "B", c1x: "C" },
    });
    const rankOf = (id: string) =>
      ranking.find((p) => p.registrationId === id)?.rank;
    expect(["a1", "a2", "a3", "b1", "b2"].map(rankOf)).toEqual([1, 1, 1, 1, 1]);
    // Two groups tied at first: the next group is third, not sixth.
    expect(rankOf("c1x")).toBe(3);
  });

  test("a group awaiting a fix has no place and does not use one", () => {
    const scores: EngineScore[] = [
      jury("a1", "j1", "c1", 30),
      jury("a2", "j1", "c1", 30),
      jury("b1", "j1", "c1", 25),
      jury("c1x", "j1", "c1", 20),
    ];
    const { ranking, participants } = computeCategoryResults({
      registrationIds: ["a1", "a2", "b1", "c1x"],
      criteria: [crit("c1")],
      scores,
      maxExaminers: 1,
      groupOf: { a1: "A", a2: "A", b1: "B", c1x: "C" },
      noPlaceRegistrationIds: ["a1", "a2"],
    });
    const rankOf = (id: string) =>
      participants.find((p) => p.registrationId === id)?.rank;
    expect(rankOf("a1")).toBeNull();
    expect(rankOf("b1")).toBe(1);
    expect(rankOf("c1x")).toBe(2);
    expect(ranking.map((p) => p.registrationId)).toEqual(["b1", "c1x"]);
  });

  describe("participants outside the frozen Top-N pool", () => {
    // c-early belongs to the phase before the Top-N phase, c-final to the Top-N one.
    const criteria = [
      crit("c-early", { phaseId: "p1" }),
      crit("c-final", { phaseId: "p2" }),
    ];
    const scores: EngineScore[] = [
      jury("q1", "j1", "c-early", 10),
      jury("q1", "j1", "c-final", 0),
      jury("q2", "j1", "c-early", 9),
      jury("q2", "j1", "c-final", 1),
      // Not qualified: only the early phase was scored.
      jury("n1", "j1", "c-early", 8),
      jury("n2", "j1", "c-early", 8),
      jury("n3", "j1", "c-early", 3),
    ];
    const input = {
      registrationIds: ["q1", "q2", "n1", "n2", "n3"],
      criteria,
      scores,
      maxExaminers: 1,
      rankingRegistrationIds: ["q1", "q2"],
      fixedTopNRegistrationIds: ["q1", "q2"],
      nonQualifiedCriterionIds: ["c-early"],
    };

    test("become official with the earlier phases only and are placed after the qualified, the places continuing, ties skipping", () => {
      const { ranking, participants, topNRegistrationIds } =
        computeCategoryResults(input);
      const byId = (id: string) =>
        participants.find((p) => p.registrationId === id)!;
      expect(byId("n1").status).toBe("official");
      expect(byId("n1").total).toBe(8);
      expect(byId("n1").criteriaAverages["c-final"]).toBeUndefined();
      // q1 and q2 tie at 10; the others follow at 3 (tied) and 5.
      expect(ranking.map((p) => [p.registrationId, p.rank])).toEqual([
        ["q1", 1],
        ["q2", 1],
        ["n1", 3],
        ["n2", 3],
        ["n3", 5],
      ]);
      expect(topNRegistrationIds).toEqual(["q1", "q2"]);
    });

    test("the qualified stay first even when one not qualified totals more", () => {
      const { ranking } = computeCategoryResults({
        ...input,
        scores: [
          jury("q1", "j1", "c-early", 1),
          jury("q1", "j1", "c-final", 0),
          jury("q2", "j1", "c-early", 1),
          jury("q2", "j1", "c-final", 0),
          jury("n1", "j1", "c-early", 9),
        ],
        registrationIds: ["q1", "q2", "n1"],
      });
      expect(ranking.map((p) => [p.registrationId, p.rank])).toEqual([
        ["q1", 1],
        ["q2", 1],
        ["n1", 3],
      ]);
    });

    test("without the extra input they are held to every criterion, as before", () => {
      const { participants } = computeCategoryResults({
        ...input,
        nonQualifiedCriterionIds: undefined,
      });
      expect(participants.find((p) => p.registrationId === "n1")?.status).toBe(
        "pending",
      );
    });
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
