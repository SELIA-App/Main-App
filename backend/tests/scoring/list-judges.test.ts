import { describe, expect, test } from "bun:test";
import { listJudgesFn } from "../../src/app/scoring/listJudgesFn";
import type { ParticipantDirectory, ParticipantProfile } from "../../src/core";

const profile = (
  id: string,
  name: string | null,
  email: string | null,
): ParticipantProfile =>
  ({ id, name, email, username: null } as unknown as ParticipantProfile);

describe("listJudgesFn", () => {
  test("maps directory profiles to judge summaries, sorted by name", async () => {
    const directory = {
      listByScope: async (scope: string) => {
        expect(scope).toBe("manage:scores");
        return [
          profile("u2", "Zoe", "zoe@x.io"),
          profile("u1", "Alice", "alice@x.io"),
        ];
      },
      ensureAllIds: async () => {}
    } as unknown as ParticipantDirectory;

    const judges = await listJudgesFn({ participantDirectory: directory });

    expect(judges.map((j) => j.name)).toEqual(["Alice", "Zoe"]);
    expect(judges[0]).toEqual({
      subject: "u1",
      name: "Alice",
      email: "alice@x.io",
      username: null,
    });
  });
});
