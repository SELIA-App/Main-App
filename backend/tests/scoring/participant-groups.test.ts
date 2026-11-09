import { describe, expect, test } from "bun:test";
import { listParticipantGroupsFn } from "../../src/app/scoring/participantGroupFns";
import { withMainParticipation } from "../support/participations";
import type {
  ParticipantGroup,
  ParticipantGroupRepository,
  Registration,
  RegistrationRepository,
} from "../../src/core";

describe("listParticipantGroupsFn", () => {
  test("lists each group with the registrations that belong to it", async () => {
    const groups = [{ id: "g1" }, { id: "g2" }] as ParticipantGroup[];
    const registrations = [
      { id: "r1", categoryId: "cat", participantGroupId: "g1" },
      { id: "r2", categoryId: "cat", participantGroupId: "g1" },
      { id: "r3", categoryId: "cat", participantGroupId: null },
    ].map(withMainParticipation) as unknown as Registration[];

    const result = await listParticipantGroupsFn(
      { eventId: "e1", categoryId: "cat" },
      {
        participantGroupRepository: {
          listByEventCategory: async () => groups,
        } as unknown as ParticipantGroupRepository,
        registrationRepository: {
          listByEvent: async () => registrations,
        } as unknown as RegistrationRepository,
      },
    );

    expect(result.map((g) => [g.id, g.registrationIds])).toEqual([
      ["g1", ["r1", "r2"]],
      ["g2", []],
    ]);
  });
});
