import { describe, expect, test } from "bun:test";
import { jurorCriteria } from "../../src/app/scoring/phaseLock";

const PHASES = [
  { id: "p1", order: 1 },
  { id: "p2", order: 2 },
  { id: "p3", order: 3 },
];
const CRITERIA = [
  { id: "c1", phaseId: "p1" },
  { id: "c2", phaseId: "p2" },
  { id: "any", phaseId: null },
];

const split = (assigned: (string | null)[], current: string | null) => {
  const { editable, locked } = jurorCriteria(CRITERIA, assigned, current, PHASES);
  return {
    editable: editable.map((c) => c.id),
    locked: locked.map((l) => [l.criterion.id, l.phaseId, l.upcoming]),
  };
};

describe("a juror's criteria by phase", () => {
  test("assigned for all phases: the current phase's and no phase's are open", () => {
    expect(split([null], "p2")).toEqual({
      editable: ["c2", "any"],
      locked: [["c1", "p1", false]],
    });
  });

  test("assigned for one phase: a criterion of no phase is theirs while that phase is current", () => {
    expect(split(["p2"], "p2")).toEqual({ editable: ["c2", "any"], locked: [] });
  });

  test("before their phase, its criteria and those of no phase are still to come", () => {
    expect(split(["p2"], "p1")).toEqual({
      editable: [],
      locked: [
        ["c2", "p2", true],
        ["any", "p2", true],
      ],
    });
  });

  test("after their phase, they are over", () => {
    expect(split(["p2"], "p3")).toEqual({
      editable: [],
      locked: [
        ["c2", "p2", false],
        ["any", "p2", false],
      ],
    });
  });

  test("of several phases, the next of theirs is named", () => {
    expect(split(["p1", "p3"], "p2").locked).toEqual([
      ["c1", "p1", false],
      ["any", "p3", true],
    ]);
  });

  test("with no current phase nothing is locked", () => {
    expect(split(["p2"], null)).toEqual({ editable: ["c2", "any"], locked: [] });
  });
});
