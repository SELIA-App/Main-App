import { fakeCategoryLabelRepository, labelRow } from "../support/category-labels";
import { describe, expect, test } from "bun:test";
import { NotComingLockedError } from "../../src/app/accommodation/logisticsFns";
import { setRegistrationTurnedInFn } from "../../src/app/registration/turnInFns";
import {
  CategoryKindLockedError,
  GroupCategorySubcategorySettingsError,
  setCategoryGroupingFn,
} from "../../src/app/scoring/categoryGroupingFns";
import { computeCategoryResults } from "../../src/app/scoring/computeCategoryResults";
import { submitScoresFn } from "../../src/app/scoring/juryScoringFns";
import {
  assignRegistrationToGroupFn,
  GroupFormingClosedError,
  GroupFullError,
  GroupTurnedInError,
} from "../../src/app/scoring/participantGroupFns";
import { getScoringBoardFn } from "../../src/app/scoring/scoringBoardFns";
import {
  GroupScoredError,
  NoParticipantGroupError,
} from "../../src/app/scoring/scoringUnit";
import {
  fakeParticipationRepository,
  withMainParticipation,
} from "../support/participations";
import type { Category, CategoryLabel, Criterion, Registration, Score } from "../../src/core";

const NOW = new Date("2026-11-14T10:00:00Z");
const HOUR = 3_600_000;
const TURNED_IN = new Date("2026-11-14T08:00:00Z");

const reg = (
  id: string,
  extra: {
    participantGroupId?: string | null;
    subcategoryId?: string | null;
    categoryLabelId?: string | null;
    turnedInAt?: Date | null;
  } = {},
): Registration =>
  withMainParticipation({
    id,
    eventId: "e1",
    code: id.replace("r", "10"),
    logtoSubject: `user-${id}`,
    status: "confirmed",
    categoryId: "cat",
    subcategoryId: null,
    participantGroupId: null,
    turnedInAt: null,
    updatedAt: NOW,
    ...extra,
  }) as unknown as Registration;

/** A small in-memory event with one group category. */
function world(opts: {
  registrations: Registration[];
  category?: Partial<Category>;
  scores?: Score[];
  notComing?: string[];
  criteria?: Partial<Criterion>[];
  assignments?: { jurySubject: string; subcategoryId: string | null }[];
  configs?: { categoryId: string; subcategoryId: string | null }[];
  labels?: CategoryLabel[];
}) {
  const registrations = opts.registrations;
  const scores: Score[] = [...(opts.scores ?? [])];
  const category = {
    id: "cat",
    eventId: "e1",
    name: "ИТ",
    isGroup: true,
    maxGroupSize: null,
    groupFormingDeadline: null,
    additionalOnly: false,
    hiddenFromPublic: false,
    allowedRoles: null,
    requiresCategoryId: null,
    ...opts.category,
  } as Category;
  const criteria = (opts.criteria ?? [{ id: "c1" }]).map(
    (c) =>
      ({
        eventId: "e1",
        categoryId: "cat",
        subcategoryId: null,
        phaseId: null,
        name: "Идея",
        maxPoints: 10,
        isAutomatic: false,
        position: 0,
        ...c,
      }) as Criterion,
  );
  const groups = [
    { id: "g1", eventId: "e1", categoryId: "cat", name: "Ракета" },
    { id: "g2", eventId: "e1", categoryId: "cat", name: "Комета" },
  ];
  let seq = 0;
  const deps = {
    categoryRepository: {
      get: async (id: string) => (id === "cat" ? category : null),
      update: async (_id: string, data: Partial<Category>) =>
        Object.assign(category, data),
      listByEvent: async () => [category],
    },
    registrationRepository: {
      get: async (id: string) => registrations.find((r) => r.id === id) ?? null,
      listByEvent: async () => registrations,
    },
    participationRepository: fakeParticipationRepository(
      () => registrations as never,
    ),
    categoryLabelRepository: fakeCategoryLabelRepository(opts.labels ?? []),
    participantGroupRepository: {
      get: async (id: string) => groups.find((g) => g.id === id) ?? null,
      listByEventCategory: async () => groups,
    },
    participantLogisticsRepository: {
      findByRegistration: async (id: string) =>
        (opts.notComing ?? []).includes(id)
          ? { registrationId: id, willAttend: false }
          : null,
      listByEvent: async () =>
        registrations.map((r) => ({
          registrationId: r.id,
          arrivedAt: NOW,
          willAttend: !(opts.notComing ?? []).includes(r.id),
          updatedAt: NOW,
        })),
    },
    scoreRepository: {
      listByRegistration: async (id: string) =>
        scores.filter((s) => s.registrationId === id),
      listByRegistrationIds: async (ids: string[]) =>
        scores.filter((s) => ids.includes(s.registrationId)),
      upsertScore: async (input: Omit<Score, "id" | "createdAt" | "updatedAt">) => {
        const existing = scores.find(
          (s) =>
            s.registrationId === input.registrationId &&
            s.criterionId === input.criterionId &&
            s.jurySubject === input.jurySubject,
        );
        if (existing) return Object.assign(existing, input);
        const row = { id: `s${++seq}`, updatedAt: NOW, ...input } as Score;
        scores.push(row);
        return row;
      },
      delete: async (id: string) => {
        scores.splice(
          scores.findIndex((s) => s.id === id),
          1,
        );
      },
    },
    criterionRepository: {
      listByEventCategory: async () => criteria,
    },
    eventScoringConfigRepository: {
      findScope: async () => ({ pointStep: 0.5, maxExaminers: 1, topN: null }),
      listByEvent: async () => opts.configs ?? [],
    },
    juryAssignmentRepository: {
      listByJury: async (_e: string, subject: string) =>
        (opts.assignments ?? [{ jurySubject: "j1", subcategoryId: null }])
          .filter((a) => a.jurySubject === subject)
          .map((a) => ({ ...a, eventId: "e1", categoryId: "cat", phaseId: null })),
      listByEvent: async () => [],
    },
    eventRepository: {
      get: async () => ({
        id: "e1",
        currentPhaseId: null,
        startsAt: new Date(Date.now() - HOUR),
        endsAt: new Date(Date.now() + HOUR),
      }),
    },
    phaseRepository: { get: async () => null, listByEvent: async () => [] },
    subcategoryRepository: {
      get: async (id: string) => ({ id, name: `Клас ${id}`, categoryId: "cat" }),
    },
    participantDirectory: {
      ensureAllIds: async () => {},
      findById: async (subject: string) => ({ givenName: `Име ${subject}` }),
    },
  };
  return { deps: deps as never, registrations, scores, category };
}

const juryScore = (registrationId: string, value: number): Score =>
  ({
    id: `x-${registrationId}`,
    registrationId,
    criterionId: "c1",
    jurySubject: "j1",
    value,
    isFinished: true,
    source: "jury",
  }) as Score;

describe("setCategoryGroupingFn", () => {
  const body = { isGroup: true, maxGroupSize: 4, groupFormingDeadline: null };

  test("makes a category a group category with its settings", async () => {
    const { deps, category } = world({
      registrations: [reg("r1")],
      category: { isGroup: false },
    });
    await setCategoryGroupingFn(
      {
        eventId: "e1",
        categoryId: "cat",
        body: { ...body, groupFormingDeadline: "2026-11-14T12:00:00+02:00" },
      },
      deps,
    );
    expect(category.isGroup).toBe(true);
    expect(category.maxGroupSize).toBe(4);
    expect(category.groupFormingDeadline).toEqual(new Date("2026-11-14T10:00:00Z"));
  });

  test("the kind does not change once anything is turned in; the settings do", async () => {
    const { deps, category } = world({
      registrations: [reg("r1", { turnedInAt: TURNED_IN })],
      category: { isGroup: false },
    });
    await expect(
      setCategoryGroupingFn({ eventId: "e1", categoryId: "cat", body }, deps),
    ).rejects.toBeInstanceOf(CategoryKindLockedError);
    expect(category.isGroup).toBe(false);
    await setCategoryGroupingFn(
      { eventId: "e1", categoryId: "cat", body: { ...body, isGroup: false } },
      deps,
    );
    expect(category.maxGroupSize).toBe(4);
  });

  test("a category with subcategory criteria or settings cannot become a group category", async () => {
    const withCriterion = world({
      registrations: [],
      category: { isGroup: false },
      criteria: [{ id: "c1", subcategoryId: "s1" }],
    });
    await expect(
      setCategoryGroupingFn({ eventId: "e1", categoryId: "cat", body }, withCriterion.deps),
    ).rejects.toBeInstanceOf(GroupCategorySubcategorySettingsError);
    const withConfig = world({
      registrations: [],
      category: { isGroup: false },
      configs: [{ categoryId: "cat", subcategoryId: "s1" }],
    });
    await expect(
      setCategoryGroupingFn({ eventId: "e1", categoryId: "cat", body }, withConfig.deps),
    ).rejects.toBeInstanceOf(GroupCategorySubcategorySettingsError);
  });
});

describe("assignRegistrationToGroupFn", () => {
  const coordinator = { isAdmin: false, now: NOW };
  const admin = { isAdmin: true, now: NOW };
  const assign = (
    deps: never,
    registrationId: string,
    participantGroupId: string | null,
    editor = coordinator,
  ) => assignRegistrationToGroupFn({ registrationId, participantGroupId }, editor, deps);

  test("someone marked „Няма да дойде“ is not put into a group", async () => {
    const { deps, registrations } = world({ registrations: [reg("r1")], notComing: ["r1"] });
    await expect(assign(deps, "r1", "g1")).rejects.toBeInstanceOf(NotComingLockedError);
    expect(registrations[0]!.participations[0]!.participantGroupId).toBeNull();
  });

  test("nobody joins a full group", async () => {
    const { deps } = world({
      registrations: [reg("r1", { participantGroupId: "g1" }), reg("r2")],
      category: { maxGroupSize: 1 },
    });
    await expect(assign(deps, "r2", "g1")).rejects.toBeInstanceOf(GroupFullError);
  });

  test("before the deadline a group that has turned in keeps its members", async () => {
    const { deps } = world({
      registrations: [
        reg("r1", { participantGroupId: "g1", turnedInAt: TURNED_IN }),
        reg("r2", { participantGroupId: "g1", turnedInAt: TURNED_IN }),
        reg("r3"),
      ],
    });
    await expect(assign(deps, "r3", "g1")).rejects.toBeInstanceOf(GroupTurnedInError);
    await expect(assign(deps, "r2", null)).rejects.toBeInstanceOf(GroupTurnedInError);
  });

  test("after the deadline only the scoring admin changes groups", async () => {
    const { deps } = world({
      registrations: [reg("r1")],
      category: { groupFormingDeadline: new Date(NOW.getTime() - HOUR) },
    });
    await expect(assign(deps, "r1", "g1")).rejects.toBeInstanceOf(GroupFormingClosedError);
    await assign(deps, "r1", "g1", admin);
  });

  test("the admin's change of a scored group moves the scores and the turn-in with membership", async () => {
    const { deps, registrations, scores } = world({
      registrations: [
        reg("r1", { participantGroupId: "g1", turnedInAt: TURNED_IN }),
        reg("r2", { participantGroupId: "g1", turnedInAt: TURNED_IN }),
        reg("r3"),
      ],
      category: { groupFormingDeadline: new Date(NOW.getTime() - HOUR) },
      scores: [juryScore("r1", 7), { ...juryScore("r2", 7), id: "x-r2b" }],
    });
    await assign(deps, "r2", null, admin);
    expect(registrations[1]!.participations[0]!.turnedInAt).toBeNull();
    expect(scores.filter((s) => s.registrationId === "r2")).toEqual([]);

    await assign(deps, "r3", "g1", admin);
    expect(registrations[2]!.participations[0]!.turnedInAt).toEqual(TURNED_IN);
    expect(scores.find((s) => s.registrationId === "r3")).toMatchObject({
      criterionId: "c1",
      jurySubject: "j1",
      value: 7,
      isFinished: true,
    });
  });
});

describe("turn-in in a group category", () => {
  test("marks and clears the whole group", async () => {
    const { deps, registrations } = world({
      registrations: [
        reg("r1", { participantGroupId: "g1" }),
        reg("r2", { participantGroupId: "g1" }),
        reg("r3", { participantGroupId: "g2" }),
      ],
    });
    const result = await setRegistrationTurnedInFn("r2", true, deps, "staff");
    expect(result?.memberIds).toEqual(["r1", "r2"]);
    expect(registrations.map((r) => r.participations[0]!.turnedInAt !== null)).toEqual([true, true, false]);
    await setRegistrationTurnedInFn("r1", false, deps, "staff");
    expect(registrations.map((r) => r.participations[0]!.turnedInAt)).toEqual([null, null, null]);
  });

  test("not without a group, nor with a member marked „Няма да дойде“", async () => {
    const { deps } = world({
      registrations: [
        reg("r1", { participantGroupId: "g1" }),
        reg("r2", { participantGroupId: "g1" }),
        reg("r3"),
      ],
      notComing: ["r2"],
    });
    await expect(setRegistrationTurnedInFn("r3", true, deps, "staff")).rejects.toBeInstanceOf(
      NoParticipantGroupError,
    );
    await expect(setRegistrationTurnedInFn("r1", true, deps, "staff")).rejects.toBeInstanceOf(
      NotComingLockedError,
    );
  });

  test("a group with scores keeps its turn-in", async () => {
    const { deps } = world({
      registrations: [reg("r1", { participantGroupId: "g1", turnedInAt: TURNED_IN })],
      scores: [juryScore("r1", 5)],
    });
    await expect(setRegistrationTurnedInFn("r1", false, deps, "staff")).rejects.toBeInstanceOf(
      GroupScoredError,
    );
  });
});

describe("scoring in a group category", () => {
  const groupOfTwo = (extra: { subcategoryId?: string | null }[] = [{}, {}]) => [
    reg("r1", { participantGroupId: "g1", turnedInAt: TURNED_IN, ...extra[0] }),
    reg("r2", { participantGroupId: "g1", turnedInAt: TURNED_IN, ...extra[1] }),
  ];

  test("a juror's score is written for every member alike", async () => {
    const { deps, scores } = world({ registrations: groupOfTwo() });
    await submitScoresFn(
      { registrationId: "r2", jurySubject: "j1", items: [{ criterionId: "c1", value: 6 }] },
      deps,
    );
    expect(scores.map((s) => [s.registrationId, s.value])).toEqual([
      ["r1", 6],
      ["r2", 6],
    ]);
  });

  test("a juror of one subcategory scores the groups with a member in it", async () => {
    const { deps, scores } = world({
      registrations: groupOfTwo([{ subcategoryId: "s1" }, { subcategoryId: "s2" }]),
      assignments: [{ jurySubject: "j1", subcategoryId: "s2" }],
    });
    await submitScoresFn(
      { registrationId: "r1", jurySubject: "j1", items: [{ criterionId: "c1", value: 4 }] },
      deps,
    );
    expect(scores).toHaveLength(2);
  });

  test("a group with a member marked „Няма да дойде“ is not scored", async () => {
    const { deps, scores } = world({ registrations: groupOfTwo(), notComing: ["r2"] });
    await expect(
      submitScoresFn(
        { registrationId: "r1", jurySubject: "j1", items: [{ criterionId: "c1", value: 6 }] },
        deps,
      ),
    ).rejects.toBeInstanceOf(NotComingLockedError);
    expect(scores).toEqual([]);
  });

  test("the board's group members carry their labels; the group row itself carries none", async () => {
    const { deps } = world({
      registrations: [
        reg("r1", { participantGroupId: "g1", categoryLabelId: "l-design" }),
        reg("r2", { participantGroupId: "g1", categoryLabelId: "l-concept" }),
        reg("r3", { participantGroupId: "g1", categoryLabelId: "l-other" }),
        reg("r4"),
      ],
      labels: [
        labelRow("cat", "Дизайн", { id: "l-design" }),
        labelRow("cat", "Концепция", { id: "l-concept" }),
        // A label of another category (the category changed since) is not shown.
        labelRow("elsewhere", "Чужд", { id: "l-other" }),
      ],
    });
    const board = await getScoringBoardFn(
      { eventId: "e1", categoryId: "cat", subcategoryId: null },
      { subject: "j1", isAdmin: false, now: new Date() },
      deps,
    );
    const group = board.participants.find((p) => p.group)!;
    expect(group.categoryLabelName).toBeNull();
    expect(group.group!.members.map((m) => [m.registrationId, m.categoryLabelName])).toEqual([
      ["r1", "Дизайн"],
      ["r2", "Концепция"],
      ["r3", null],
    ]);
    expect(board.participants.find((p) => p.registrationId === "r4")!.categoryLabelName).toBeNull();
  });

  test("the board lists one row per group, and who has no group, blocked", async () => {
    const { deps } = world({
      registrations: [...groupOfTwo(), reg("r3")],
      notComing: [],
    });
    const board = await getScoringBoardFn(
      { eventId: "e1", categoryId: "cat", subcategoryId: null },
      { subject: "j1", isAdmin: false, now: new Date() },
      deps,
    );
    expect(board.isGroup).toBe(true);
    expect(
      board.participants.map((p) => [
        p.registrationId,
        p.group?.name ?? null,
        p.group?.members.map((m) => m.registrationId) ?? null,
        p.scoringBlocked,
      ]),
    ).toEqual([
      ["r1", "Ракета", ["r1", "r2"], null],
      ["r3", null, null, "no_group"],
    ]);
  });
});

describe("computeCategoryResults with groups", () => {
  test("Top-N counts groups, whose members share a place", () => {
    const score = (registrationId: string, value: number) => ({
      registrationId,
      criterionId: "c1",
      jurySubject: "j1",
      value,
      isFinished: true,
      source: "jury" as const,
    });
    const results = computeCategoryResults({
      registrationIds: ["a1", "a2", "a3", "b1", "b2", "c1"],
      criteria: [{ id: "c1", phaseId: null, isAutomatic: false }],
      scores: [
        score("a1", 9),
        score("a2", 9),
        score("a3", 9),
        score("b1", 7),
        score("b2", 7),
        score("c1", 5),
      ],
      maxExaminers: 1,
      topN: 2,
      groupOf: { a1: "A", a2: "A", a3: "A", b1: "B", b2: "B", c1: "C" },
    });
    expect(results.topNRegistrationIds.sort()).toEqual(["a1", "a2", "a3", "b1", "b2"]);
    expect(results.participants.find((p) => p.registrationId === "b2")?.rank).toBe(2);
  });
});
