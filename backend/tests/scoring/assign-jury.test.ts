import { describe, expect, test } from "bun:test";
import { assignJuryFn } from "../../src/app/scoring/juryFns";
import type { JuryAssignment, JuryAssignmentRepository } from "../../src/core";

function fakeRepository(existing: Partial<JuryAssignment>[]) {
  const created: unknown[] = [];
  let next = 0;
  const repository = {
    listByEvent: async () => existing as JuryAssignment[],
    create: async (input: Partial<JuryAssignment>) => {
      created.push(input);
      return { id: `new-${++next}`, subcategoryId: null, phaseId: null, ...input } as JuryAssignment;
    },
  } as unknown as JuryAssignmentRepository;
  return { created, juryAssignmentRepository: repository };
}

describe("assigning jury members", () => {
  test("makes each new assignment once and lists every requested one", async () => {
    const world = fakeRepository([
      { id: "old-1", jurySubject: "ana", categoryId: "cat-1", subcategoryId: null, phaseId: null },
    ]);
    const result = await assignJuryFn(
      {
        eventId: "ev-1",
        assignments: [
          { jurySubject: "ana", categoryId: "cat-1", subcategoryId: null, phaseId: null },
          { jurySubject: "ana", categoryId: "cat-1", phaseId: "ph-1" },
          { jurySubject: "bob", categoryId: "cat-1" },
          { jurySubject: "bob", categoryId: "cat-1", subcategoryId: null },
        ],
      },
      world,
    );
    expect(result.map((a) => a.id)).toEqual(["old-1", "new-1", "new-2", "new-2"]);
    expect(world.created).toEqual([
      { jurySubject: "ana", categoryId: "cat-1", phaseId: "ph-1", eventId: "ev-1" },
      { jurySubject: "bob", categoryId: "cat-1", eventId: "ev-1" },
    ]);
  });
});
