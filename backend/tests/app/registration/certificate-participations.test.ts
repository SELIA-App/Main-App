import { describe, expect, test } from "bun:test";
import { listParticipantsFn } from "../../../src/app/registration/listParticipantsFn";
import { makeAccommodationDeps, registration } from "../../accommodation/fakes";
import { additionalParticipationOf } from "../../support/participations";

const EVENT = "event-1";
const SOLO = "cat-solo";
const ANEKDOT = "cat-anekdot";
const TEAM = "cat-team";
const turnedIn = new Date("2026-01-01T00:00:00Z");

const category = (id: string, name: string, isGroup = false) => ({
  id,
  eventId: EVENT,
  name,
  isGroup,
});

/**
 * s1 and s2: students in Solo (s1 also in Anecdote); t1: a teacher with an
 * empty main participation and Anecdote; t2: a teacher with only the certificate
 * for taking part; g1/g2: a group in Team, g2 marked „Няма да дойде“.
 */
function setup(divisions = false) {
  const s1 = registration({
    id: "s1",
    categoryId: SOLO,
    subcategoryId: divisions ? "sub-a" : null,
    turnedInAt: turnedIn,
  });
  s1.participations.push(
    additionalParticipationOf("s1", "s1-anekdot", ANEKDOT, { turnedInAt: turnedIn }),
  );
  const s2 = registration({
    id: "s2",
    categoryId: SOLO,
    subcategoryId: divisions ? "sub-b" : null,
    turnedInAt: turnedIn,
  });
  const t1 = registration({ id: "t1", participationRole: "teacher", certificateStatus: "written" });
  t1.participations.push(
    additionalParticipationOf("t1", "t1-anekdot", ANEKDOT, {
      turnedInAt: turnedIn,
      certificateStatus: "handwritten",
    }),
  );
  const t2 = registration({ id: "t2", participationRole: "teacher" });
  const g1 = registration({
    id: "g1",
    categoryId: TEAM,
    participantGroupId: "group-1",
    turnedInAt: turnedIn,
  });
  const g2 = registration({
    id: "g2",
    categoryId: TEAM,
    participantGroupId: "group-1",
    turnedInAt: turnedIn,
  });
  const { dependencies } = makeAccommodationDeps({
    registrations: [s1, s2, t1, t2, g1, g2],
    logistics: [
      { id: "l-g2", eventId: EVENT, registrationId: "g2", willAttend: false },
    ],
  });

  const totals: Record<string, Record<string, number>> = {
    [SOLO]: { s1: 9, s2: 7 },
    [ANEKDOT]: { s1: 5, t1: 8 },
    [TEAM]: { g1: 6, g2: 6 },
  };
  const computations: string[] = [];
  const categories = [
    category(SOLO, "Соло"),
    category(ANEKDOT, "Анекдот"),
    category(TEAM, "Отбор", true),
  ];
  return {
    computations,
    deps: {
      ...(dependencies as object),
      participantDirectory: {
        findById: async () => null,
        listByScope: async () => [],
        ensureAllIds: async () => {},
      },
      categoryRepository: {
        get: async (id: string) => categories.find((c) => c.id === id) ?? null,
        listByEvent: async () => categories,
      },
      criterionRepository: {
        listByEventCategory: async (_event: string, categoryId: string) => {
          computations.push(categoryId);
          return [
            { id: `c-${categoryId}`, categoryId, subcategoryId: null, phaseId: null, isAutomatic: false },
          ];
        },
      },
      scoreRepository: {
        listByRegistrationIds: async () =>
          Object.entries(totals).flatMap(([categoryId, byRegistration]) =>
            Object.entries(byRegistration).map(([registrationId, value]) => ({
              registrationId,
              criterionId: `c-${categoryId}`,
              jurySubject: "j1",
              value,
              isFinished: true,
              source: "jury",
            })),
          ),
      },
      eventScoringConfigRepository: {
        findScope: async () => ({ maxExaminers: 1, topN: 1 }),
      },
      subcategoryRepository: {
        get: async (id: string) => ({ id, categoryId: SOLO }),
      },
      eventRepository: { get: async () => ({ currentPhaseId: null }) },
      phaseRepository: { get: async () => null, listByEvent: async () => [] },
      eventTeamRepository: { listByEvent: async () => [] },
      juryAssignmentRepository: { listByEvent: async () => [] },
      participantGroupRepository: {
        getAll: async () => [],
        listByEventCategory: async (_event: string, categoryId: string) =>
          categoryId === TEAM ? [{ id: "group-1", name: "Екип" }] : [],
      },
    } as never,
  };
}

async function certificatesOf(divisions = false) {
  const { deps, computations } = setup(divisions);
  const { participants } = await listParticipantsFn(
    { eventId: EVENT, scopes: ["scoring:certificates"], subject: "staff", includeCancelled: false },
    deps,
  );
  return {
    computations,
    byId: new Map(participants.map((row) => [row.id, row.certificates!])),
  };
}

describe("certificates per participation", () => {
  test("in a category with divisions the rank is within the person's division", async () => {
    const { byId } = await certificatesOf(true);
    const solo = (id: string) =>
      byId.get(id)!.participations.find((p) => p.categoryId === SOLO)!;
    expect(solo("s1")).toMatchObject({ rank: 1, laureate: true });
    expect(solo("s2")).toMatchObject({ rank: 1, laureate: true });
  });

  test("a person in two categories has a line for each, with its own rank and laureate status", async () => {
    const { byId } = await certificatesOf();
    const lines = byId.get("s1")!.participations;
    expect(lines.map((l) => [l.categoryId, l.categoryName, l.isMain, l.rank, l.laureate])).toEqual([
      [SOLO, "Соло", true, 1, true],
      [ANEKDOT, "Анекдот", false, 2, false],
    ]);
  });

  test("a teacher's empty main participation is the certificate for taking part, apart from their category's line", async () => {
    const { byId } = await certificatesOf();
    const lines = byId.get("t1")!.participations;
    expect(lines).toHaveLength(2);
    expect(lines[0]).toMatchObject({
      isMain: true,
      categoryId: null,
      categoryName: null,
      certificateStatus: "written",
      rank: null,
      laureate: false,
    });
    expect(lines[1]).toMatchObject({
      id: "t1-anekdot",
      isMain: false,
      categoryId: ANEKDOT,
      certificateStatus: "handwritten",
      rank: 1,
      laureate: true,
    });
    // The flat fields describe the main participation.
    expect(byId.get("t1")).toMatchObject({ certificateStatus: "written", rank: null });
    expect(byId.get("t2")!.participations).toHaveLength(1);
  });

  test("no certificate row has the old flags", async () => {
    const { byId } = await certificatesOf();
    expect(JSON.stringify([...byId.values()])).not.toContain("andwrittenCertificate");
    expect(JSON.stringify([...byId.values()])).not.toContain("certificateWritten");
  });

  test("a group awaiting a fix has no rank", async () => {
    const { byId } = await certificatesOf();
    expect(byId.get("g1")!.participations[0]!.rank).toBeNull();
    expect(byId.get("g2")!.participations[0]!.rank).toBeNull();
  });

  test("results are computed once per category, not per person", async () => {
    const { computations } = await certificatesOf();
    expect([...computations].sort()).toEqual([ANEKDOT, SOLO, TEAM].sort());
  });
});
