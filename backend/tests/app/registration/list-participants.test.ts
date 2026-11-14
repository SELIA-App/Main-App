import { describe, expect, test } from "bun:test";
import {
  CancelledParticipantsAccessError,
  listParticipantsFn,
} from "../../../src/app/registration/listParticipantsFn";
import {
  fieldGroupsFor,
  isBoardingOnly,
  type FieldGroup,
  type ParticipantProfile,
  type Permission,
} from "../../../src/core";
import { makeAccommodationDeps, registration } from "../../accommodation/fakes";

const EVENT = "event-1";

const profile = (
  id: string,
  name: string,
  names: Partial<Pick<ParticipantProfile, "middleName" | "familyName">> = {},
): ParticipantProfile => ({
  id,
  username: null,
  email: `${id}@example.com`,
  phone: "0888123456",
  name,
  givenName: name,
  middleName: null,
  familyName: null,
  birthdate: "2010-01-01",
  gender: "female",
  githubUsername: null,
  discordId: null,
  avatar: null,
  customData: {},
  ...names,
});

function setup(categoryLabels: ({ id: string } & Record<string, unknown>)[] = []) {
  const { dependencies } = makeAccommodationDeps({
    categoryLabels,
    schools: [
      { id: "s1", fullName: "School One", shortName: "S1", settlement: "Sofia" },
    ],
    registrations: [
      registration({
        id: "r1",
        schoolId: "s1",
        categoryId: "cat",
        categoryLabelId: "l-design",
        turnedInAt: new Date("2026-01-01T00:00:00Z"),
      }),
      registration({
        id: "r2",
        schoolId: "s1",
        categoryId: "cat",
        turnedInAt: new Date("2026-01-01T00:00:00Z"),
      }),
      registration({ id: "r3", status: "cancelled_by_participant" }),
      registration({
        id: "r4",
        status: "cancelled_by_admin",
        cancellationReason:
          "Заменен от Нов Ученик (CODE1) [ref:r1;bus:b1|Bus;group:g1|Group]",
      }),
    ],
    logistics: [
      {
        id: "log-r1",
        eventId: EVENT,
        registrationId: "r1",
        arrivedAt: new Date("2026-01-01T08:00:00Z"),
      },
    ],
  });
  const profiles = new Map([
    ["sub-r1", profile("sub-r1", "Мария")],
    ["sub-r2", profile("sub-r2", "Иван", { middleName: "Петров", familyName: "Иванов" })],
    ["sub-r4", profile("sub-r4", "Стар Ученик")],
  ]);
  const score = (registrationId: string, value: number) => ({
    registrationId,
    criterionId: "c1",
    jurySubject: "j1",
    value,
    isFinished: true,
    source: "jury",
  });
  return {
    ...(dependencies as object),
    participantDirectory: {
      findById: async (id: string) => profiles.get(id) ?? null,
      listByScope: async () => [],
      ensureAllIds: async () => {},
    },
    categoryRepository: { get: async () => null, listByEvent: async () => [] },
    criterionRepository: {
      listByEventCategory: async () => [
        { id: "c1", categoryId: "cat", subcategoryId: null, phaseId: null, isAutomatic: false },
      ],
    },
    scoreRepository: {
      listByRegistrationIds: async () => [score("r1", 9), score("r2", 7)],
    },
    eventScoringConfigRepository: {
      findScope: async () => ({ maxExaminers: 1, topN: 1 }),
    },
    subcategoryRepository: { get: async () => null, listByEvent: async () => [] },
    eventRepository: { get: async () => ({ currentPhaseId: null }) },
    phaseRepository: { get: async () => null, listByEvent: async () => [] },
    eventTeamRepository: { listByEvent: async () => [{ memberSubject: "sub-r2" }] },
    juryAssignmentRepository: { listByEvent: async () => [{ jurySubject: "j1" }] },
    participantGroupRepository: {
      getAll: async () => [],
      listByEventCategory: async () => [],
    },
  } as never;
}

const list = (scopes: Permission[], includeCancelled = false) =>
  listParticipantsFn(
    { eventId: EVENT, scopes, subject: "staff", includeCancelled },
    setup(),
  );

describe("fieldGroupsFor", () => {
  const cases: [Permission, FieldGroup[]][] = [
    ["events:admin", ["basics", "travel", "accommodation", "personal", "certificates", "admin"]],
    ["accommodation:admin", ["basics", "travel", "accommodation", "personal"]],
    ["accommodation:rooms", ["basics", "travel", "accommodation", "personal"]],
    ["accommodation:arrivals", ["basics", "travel", "accommodation", "personal"]],
    ["logistics:admin", ["basics", "travel"]],
    ["logistics:boarding", ["basics", "travel"]],
    ["scoring:admin", ["basics", "certificates", "turnIn", "awards"]],
    ["scoring:coordinator", ["basics", "turnIn", "awards"]],
    ["scoring:turn-in", ["basics", "turnIn"]],
    ["scoring:certificates", ["basics", "certificates"]],
    ["service:read-accommodation", ["basics", "travel", "accommodation"]],
    ["scoring:jury", []],
    ["system:admin", []],
    ["service:read-registrations", []],
  ];
  for (const [permission, groups] of cases) {
    test(`${permission} → ${groups.join(", ") || "no access"}`, () => {
      expect(fieldGroupsFor([permission])).toEqual(groups);
    });
  }

  test("several permissions get the union of their groups", () => {
    expect(fieldGroupsFor(["logistics:boarding", "scoring:turn-in"])).toEqual([
      "basics",
      "travel",
      "turnIn",
    ]);
  });

  test("boarding is the only way in only without another list permission", () => {
    expect(isBoardingOnly(["logistics:boarding"])).toBe(true);
    expect(isBoardingOnly(["logistics:boarding", "scoring:jury"])).toBe(true);
    expect(isBoardingOnly(["logistics:boarding", "accommodation:rooms"])).toBe(false);
  });
});

describe("listParticipantsFn", () => {
  test("rows carry exactly the caller's groups", async () => {
    const { groups, participants } = await list(["logistics:admin"]);
    expect(groups).toEqual(["basics", "travel"]);
    expect(Object.keys(participants[0]!).sort()).toEqual(["basics", "id", "travel"]);
    expect(participants[0]!.basics).toMatchObject({
      code: "r1",
      name: "Мария",
      school: { id: "s1", name: "S1", settlement: "Sofia" },
    });
    expect(participants[0]!.travel?.phone).toBe("0888123456");
  });

  test("Travel carries the travel group's id and name, for the coach to group by", async () => {
    const full = await list(["events:admin"]);
    const coach = await list(["logistics:admin"]);
    const group = full.participants[0]!.accommodation?.travelGroup;
    expect(group).toBeTruthy();
    expect(coach.participants[0]!.accommodation).toBeUndefined();
    expect(coach.participants[0]!.travel?.travelGroup).toEqual({
      id: group!.id,
      name: group!.name,
    });
  });

  function escortSetup() {
    const buses = [
      { id: "b1", eventId: EVENT, name: "Автобус 1", escortSubjects: ["escort-1"] },
      { id: "b2", eventId: EVENT, name: "Автобус 2", escortSubjects: ["escort-2"] },
    ];
    const assignments = [
      { id: "ba1", eventId: EVENT, busId: "b1", registrationId: "r1" },
      { id: "ba2", eventId: EVENT, busId: "b2", registrationId: "r2" },
    ];
    const listBy = <T extends Record<string, unknown>>(rows: T[], field: string) =>
      async (value: string) => rows.filter((row) => row[field] === value);
    const dependencies = {
      ...(setup() as object),
      busRepository: { listByEvent: listBy(buses, "eventId") },
      busAssignmentRepository: {
        listByEvent: listBy(assignments, "eventId"),
        listByBus: listBy(assignments, "busId"),
        findByRegistration: async (id: string) =>
          assignments.find((a) => a.registrationId === id) ?? null,
      },
    } as never;
    const asEscort = (subject: string, scopes: Permission[] = []) =>
      listParticipantsFn(
        {
          eventId: EVENT,
          scopes: ["logistics:boarding", ...scopes],
          subject,
          includeCancelled: false,
        },
        dependencies,
      );
    return { asEscort };
  }

  test("an escort sees only the passengers of the coach they escort", async () => {
    const { asEscort } = escortSetup();
    const first = await asEscort("escort-1");
    expect(first.participants.map((p) => p.id)).toEqual(["r1"]);
    expect(first.participants[0]!.travel?.bus).toEqual({ id: "b1", name: "Автобус 1" });
    expect((await asEscort("escort-2")).participants.map((p) => p.id)).toEqual(["r2"]);
    expect((await asEscort("nobody")).participants).toEqual([]);
    expect((await asEscort("escort-1")).historicalSubstitutions).toEqual([]);
  });

  test("an escort with another list permission gets Travel only for their coach", async () => {
    const { asEscort } = escortSetup();
    const { participants, historicalSubstitutions } = await asEscort("escort-1", [
      "scoring:turn-in",
    ]);
    // Every row stays for the turn-in desk; the coach's data only for r1.
    expect(participants.map((p) => p.id)).toEqual(["r1", "r2"]);
    expect(participants[0]!.travel?.bus).toEqual({ id: "b1", name: "Автобус 1" });
    expect(participants[1]!.travel).toBeUndefined();
    expect(participants[1]!.turnIn).toBeDefined();
    expect(historicalSubstitutions).toEqual([]);
  });

  test("an escort with another Travel permission sees every coach", async () => {
    const { asEscort } = escortSetup();
    const { participants } = await asEscort("escort-1", ["accommodation:arrivals"]);
    expect(participants.map((p) => p.travel?.bus?.id)).toEqual(["b1", "b2"]);
  });

  test("the awards group names the guardian by kind and two names, nothing more", async () => {
    const { dependencies } = makeAccommodationDeps({
      registrations: [
        registration({ id: "linked", guardianType: "teacher", guardianSubject: "teacher" }),
        registration({
          id: "typed",
          guardianType: "other",
          guardianName: "Петър Георгиев Петров",
          guardianPhoneNumber: "0899111222",
        }),
        registration({ id: "parent", guardianType: "parent", parentName: "Мария Иванова" }),
        registration({ id: "alone", guardianType: "standalone", guardianName: "Някой" }),
      ],
    });
    const profiles = new Map([
      ["teacher", profile("teacher", "Анна", { middleName: "Ив.", familyName: "Колева" })],
    ]);
    const { participants } = await listParticipantsFn(
      { eventId: EVENT, scopes: ["scoring:coordinator"], subject: "staff", includeCancelled: false },
      {
        ...(setup() as object),
        ...(dependencies as object),
        participantDirectory: {
          findById: async (id: string) => profiles.get(id) ?? null,
          listByScope: async () => [],
          ensureAllIds: async () => {},
        },
      } as never,
    );
    const guardians = Object.fromEntries(
      participants.map((p) => [p.id, p.awards?.guardian]),
    );
    expect(guardians).toEqual({
      linked: { type: "teacher", name: "Анна Колева" },
      typed: { type: "other", name: "Петър Петров" },
      parent: { type: "parent", name: "Мария Иванова" },
      alone: null,
    });
    expect(JSON.stringify(participants)).not.toContain("0899111222");
    expect((await list(["scoring:turn-in"])).participants[0]!.awards).toBeUndefined();
  });

  test("Basics carry the three names with the father's name as an initial", async () => {
    const { participants } = await list(["scoring:coordinator"]);
    const shortNames = Object.fromEntries(
      participants.map((p) => [p.basics.code, p.basics.shortName]),
    );
    expect(shortNames.r1).toBe("Мария");
    expect(shortNames.r2).toBe("Иван П. Иванов");
  });

  test("Basics never carry personal data", async () => {
    const { participants } = await list(["scoring:turn-in"]);
    const json = JSON.stringify(participants);
    expect(json).not.toContain("@example.com");
    expect(json).not.toContain("0888123456");
    expect(participants[0]!.turnIn?.turnedInAt).toEqual(new Date("2026-01-01T00:00:00Z"));
  });

  test("the turn-in group carries each participation's label name, for its own category", async () => {
    const result = await listParticipantsFn(
      { eventId: EVENT, scopes: ["scoring:turn-in"], subject: "staff", includeCancelled: false },
      setup([
        { id: "l-design", categoryId: "cat", name: "Дизайн", sortOrder: 0 },
        { id: "l-other", categoryId: "other", name: "Чужд", sortOrder: 0 },
      ]),
    );
    const names = new Map(
      result.participants.map((row) => [
        row.id,
        row.turnIn?.participations.map((p) => p.categoryLabelName),
      ]),
    );
    expect(names.get("r1")).toEqual(["Дизайн"]);
    expect(names.get("r2")).toEqual([null]);
    // Only the turn-in group has it; nothing else carries a label.
    const basics = await list(["logistics:admin"]);
    expect(JSON.stringify(basics.participants)).not.toContain("Дизайн");
  });

  test("a label of another category than the participation's is not shown", async () => {
    const result = await listParticipantsFn(
      { eventId: EVENT, scopes: ["scoring:turn-in"], subject: "staff", includeCancelled: false },
      setup([{ id: "l-design", categoryId: "other", name: "Чужд", sortOrder: 0 }]),
    );
    expect(
      result.participants.find((row) => row.id === "r1")?.turnIn?.participations[0]
        ?.categoryLabelName,
    ).toBeNull();
  });

  test("certificates carry the server-side rank and laureate", async () => {
    const { participants } = await list(["scoring:certificates"]);
    const byId = new Map(participants.map((row) => [row.id, row.certificates]));
    expect(byId.get("r1")).toMatchObject({ rank: 1, laureate: true });
    expect(byId.get("r2")).toMatchObject({ rank: 2, laureate: false });
  });

  test("certificates carry attendance from the Registry's arrival, without the historical substitutions", async () => {
    const { participants, historicalSubstitutions } = await list(["scoring:certificates"]);
    const byId = new Map(participants.map((row) => [row.id, row.certificates]));
    expect(byId.get("r1")?.attended).toBe(true);
    expect(byId.get("r2")?.attended).toBe(false);
    expect(historicalSubstitutions).toBeUndefined();
  });

  test("certificates mark the registrations of team members and jurors", async () => {
    const { participants } = await list(["scoring:certificates"]);
    const byId = new Map(participants.map((row) => [row.id, row.certificates]));
    expect(byId.get("r1")?.teamOrJury).toBe(false);
    expect(byId.get("r2")?.teamOrJury).toBe(true);
  });

  test("active registrations only by default", async () => {
    const { participants } = await list(["events:admin"]);
    expect(participants.map((row) => row.id)).toEqual(["r1", "r2"]);
  });

  test("cancelled rows on request for events:admin", async () => {
    const { participants } = await list(["events:admin"], true);
    expect(participants.map((row) => row.id)).toEqual(["r1", "r2", "r3", "r4"]);
  });

  test("cancelled rows are refused to everyone else", async () => {
    await expect(list(["accommodation:admin"], true)).rejects.toThrow(
      CancelledParticipantsAccessError,
    );
  });

  test("operational view includes historical substitutions with cancellationReason", async () => {
    const { participants, historicalSubstitutions } = await list(["accommodation:rooms"]);
    expect(participants.map((row) => row.id)).toEqual(["r1", "r2"]);
    expect(historicalSubstitutions?.map((row) => row.id)).toEqual(["r4"]);
    expect(historicalSubstitutions?.[0]!.basics.name).toBe("Стар Ученик");
    expect(historicalSubstitutions?.[0]!.accommodation?.cancellationReason).toContain(
      "[ref:r1;bus:b1|Bus;group:g1|Group]",
    );
    expect(historicalSubstitutions?.[0]!.travel?.cancellationReason).toContain(
      "[ref:r1;bus:b1|Bus;group:g1|Group]",
    );
  });
});
