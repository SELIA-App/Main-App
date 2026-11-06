import { describe, expect, test } from "bun:test";
import { listAssignedJurorsFn } from "../../src/app/scoring/juryFns";
import type { JuryAssignment } from "../../src/core";

const assignment = (jurySubject: string) =>
  ({ id: `a-${jurySubject}`, jurySubject }) as unknown as JuryAssignment;

describe("listAssignedJurorsFn", () => {
  test("names everyone assigned and says who lacks the juror's role", async () => {
    const jurors = await listAssignedJurorsFn(
      [assignment("j1"), assignment("j1"), assignment("lost"), assignment("gone")],
      {
        participantDirectory: {
          listByScope: async () => [
            { id: "j1", name: "Мария", email: null, username: null },
          ],
          ensureAllIds: async () => {},
          findById: async (subject: string) =>
            subject === "lost"
              ? { id: "lost", name: "Иван", email: "i@x.bg", username: null }
              : null,
        } as never,
      },
    );
    expect(jurors).toEqual([
      { subject: "j1", name: "Мария", email: null, username: null, isJuror: true },
      { subject: "lost", name: "Иван", email: "i@x.bg", username: null, isJuror: false },
      { subject: "gone", name: null, email: null, username: null, isJuror: false },
    ]);
  });
});
