import { describe, expect, test } from "bun:test";
import {
  addParticipationFn,
  ParticipationCategoryError,
  ParticipationNotFoundError,
  ParticipationRuleError,
  removeParticipationFn,
  listParticipationsFn,
  offeredCategoriesFn,
} from "../../src/app/participation/participationFns";
import { CancelledOperationalRegistrationError } from "../../src/app/accommodation/logisticsFns";
import type { Category, Subcategory } from "../../src/core";
import { category, EVENT, OTHER_EVENT, student, world } from "./participation-world";

const add = (w: ReturnType<typeof world>, categoryId: string, registrationId = "r1") =>
  addParticipationFn({ eventId: EVENT, registrationId, categoryId }, w.dependencies as never);

const remove = (
  w: ReturnType<typeof world>,
  participationId: string,
  registrationId = "r1",
) =>
  removeParticipationFn(
    { eventId: EVENT, registrationId, participationId },
    w.dependencies as never,
  );

const bracket = (
  id: string,
  categoryId: string,
  minGrade: number | null,
  maxGrade: number | null,
): Subcategory =>
  ({ id, categoryId, name: id, minGrade, maxGrade }) as Subcategory;

describe("addParticipationFn", () => {
  test("adds an additional participation after the main one", async () => {
    const w = world({
      registrations: [student("r1", "recital")],
      categories: [category({ id: "recital" }), category({ id: "anecdote" })],
    });

    const added = await add(w, "anecdote");

    expect(added).toMatchObject({
      registrationId: "r1",
      isMain: false,
      categoryId: "anecdote",
      subcategoryId: null,
    });
    expect(w.participationsOf("r1").map((p) => p.categoryId)).toEqual([
      "recital",
      "anecdote",
    ]);
  });

  test("refuses a cancelled registration", async () => {
    const w = world({
      registrations: [student("r1", "recital", [], { status: "cancelled_by_admin" })],
      categories: [category({ id: "anecdote" })],
    });
    await expect(add(w, "anecdote")).rejects.toBeInstanceOf(
      CancelledOperationalRegistrationError,
    );
  });

  test("refuses a registration of another event as not found", async () => {
    const w = world({
      registrations: [student("r1", "recital", [], { eventId: OTHER_EVENT })],
      categories: [category({ id: "anecdote" })],
    });
    await expect(add(w, "anecdote")).rejects.toMatchObject({ status: 404 });
  });

  test("refuses a category of another event, or an unknown one (400)", async () => {
    const w = world({
      registrations: [student("r1", "recital")],
      categories: [category({ id: "foreign", eventId: OTHER_EVENT })],
    });
    for (const id of ["foreign", "missing"]) {
      const error = await add(w, id).catch((e) => e);
      expect(error).toBeInstanceOf(ParticipationCategoryError);
      expect(error.status).toBe(400);
    }
    expect(w.participationsOf("r1")).toHaveLength(1);
  });

  test("refuses the category the person already has, the main one included", async () => {
    const w = world({
      registrations: [
        student("r1", "recital", [{ id: "p-anec", categoryId: "anecdote" }]),
      ],
      categories: [category({ id: "recital" }), category({ id: "anecdote" })],
    });
    for (const id of ["recital", "anecdote"]) {
      const error = await add(w, id).catch((e) => e);
      expect(error).toBeInstanceOf(ParticipationRuleError);
      expect(error.status).toBe(409);
      expect(error.message).toContain("вече участва");
    }
  });

  test("refuses a role the category is not open to; a listed role passes", async () => {
    const w = world({
      registrations: [
        student("r1", "recital"),
        student("r2", null, [], { participationRole: "teacher" }),
      ],
      categories: [
        category({ id: "recital" }),
        category({ id: "teachers", allowedRoles: ["teacher", "director"] }),
      ],
    });

    const error = await add(w, "teachers", "r1").catch((e) => e);
    expect(error).toBeInstanceOf(ParticipationRuleError);
    expect(error.message).toContain("не е отворена за ролята");

    await expect(add(w, "teachers", "r2")).resolves.toMatchObject({
      categoryId: "teachers",
    });
  });

  test("a category with no role list is open to every role", async () => {
    const w = world({
      registrations: [student("r1", null, [], { participationRole: "driver" })],
      categories: [category({ id: "open", allowedRoles: null })],
    });
    await expect(add(w, "open")).resolves.toMatchObject({ categoryId: "open" });
  });

  test("a required category must already be held, as main or additional", async () => {
    const categories = [
      category({ id: "recital", name: "Рецитал" }),
      category({ id: "extra", name: "Друга" }),
      category({ id: "group-recital", name: "Групов рецитал", requiresCategoryId: "recital" }),
    ];
    const without = world({
      registrations: [student("r1", "extra")],
      categories,
    });
    const error = await add(without, "group-recital").catch((e) => e);
    expect(error).toBeInstanceOf(ParticipationRuleError);
    expect(error.message).toContain("Рецитал");

    const asMain = world({ registrations: [student("r1", "recital")], categories });
    await expect(add(asMain, "group-recital")).resolves.toBeDefined();

    const asAdditional = world({
      registrations: [student("r1", "extra", [{ id: "p", categoryId: "recital" }])],
      categories,
    });
    await expect(add(asAdditional, "group-recital")).resolves.toBeDefined();
  });

  test("a student gets the division the grade falls in, as for the main category", async () => {
    const w = world({
      registrations: [student("r1", "recital", [], { grade: 8 })],
      categories: [category({ id: "recital" }), category({ id: "anecdote" })],
      subcategories: [
        bracket("young", "anecdote", 5, 7),
        bracket("older", "anecdote", 8, 12),
      ],
    });
    const added = await add(w, "anecdote");
    expect(added.subcategoryId).toBe("older");
  });

  test("refuses a student whose grade fits no bracket, or more than one", async () => {
    const none = world({
      registrations: [student("r1", "recital", [], { grade: 12 })],
      categories: [category({ id: "recital" }), category({ id: "anecdote" })],
      subcategories: [bracket("young", "anecdote", 5, 7)],
    });
    const error = await add(none, "anecdote").catch((e) => e);
    expect(error).toBeInstanceOf(ParticipationRuleError);
    expect(error.message).toContain("състезателна група");
    expect(none.participationsOf("r1")).toHaveLength(1);

    const overlapping = world({
      registrations: [student("r1", "recital", [], { grade: 6 })],
      categories: [category({ id: "recital" }), category({ id: "anecdote" })],
      subcategories: [bracket("a", "anecdote", 5, 7), bracket("b", "anecdote", 6, 8)],
    });
    await expect(add(overlapping, "anecdote")).rejects.toBeInstanceOf(
      ParticipationRuleError,
    );
  });

  test("a non-student has no division even when the category has brackets", async () => {
    const w = world({
      registrations: [student("r1", null, [], { participationRole: "teacher", grade: null })],
      categories: [category({ id: "anecdote" })],
      subcategories: [bracket("young", "anecdote", 5, 7)],
    });
    const added = await add(w, "anecdote");
    expect(added.subcategoryId).toBeNull();
  });

  test("a category without brackets gives a student no division", async () => {
    const w = world({
      registrations: [student("r1", "recital", [], { grade: 12 })],
      categories: [category({ id: "recital" }), category({ id: "anecdote" })],
    });
    expect((await add(w, "anecdote")).subcategoryId).toBeNull();
  });
});

describe("removeParticipationFn", () => {
  const categories = [
    category({ id: "recital" }),
    category({ id: "anecdote" }),
    category({ id: "group-recital", requiresCategoryId: "recital" }),
  ];

  test("removes the participation and the person's scores on that category's criteria only", async () => {
    const w = world({
      registrations: [
        student("r1", "recital", [{ id: "p-anec", categoryId: "anecdote" }]),
        student("r2", "recital", [{ id: "p2-anec", categoryId: "anecdote" }]),
      ],
      categories,
      criteria: [
        { id: "c-anec", categoryId: "anecdote" },
        { id: "c-rec", categoryId: "recital" },
      ],
      scores: [
        { id: "s1", registrationId: "r1", criterionId: "c-anec" },
        { id: "s2", registrationId: "r1", criterionId: "c-rec" },
        { id: "s3", registrationId: "r2", criterionId: "c-anec" },
      ],
    });

    await remove(w, "p-anec");

    expect(w.participationsOf("r1").map((p) => p.id)).toEqual(["r1-main"]);
    expect(w.deletedScores).toEqual(["s1"]);
    expect(w.scores.map((s) => s.id)).toEqual(["s2", "s3"]);
    expect(w.participationsOf("r2")).toHaveLength(2);
  });

  test("never removes the main participation", async () => {
    const w = world({ registrations: [student("r1", "recital")], categories });
    const error = await remove(w, "r1-main").catch((e) => e);
    expect(error).toBeInstanceOf(ParticipationRuleError);
    expect(error.status).toBe(409);
    expect(w.participationsOf("r1")).toHaveLength(1);
  });

  test("is refused while the participation is turned in, and keeps its scores", async () => {
    const w = world({
      registrations: [
        student("r1", "recital", [
          { id: "p-anec", categoryId: "anecdote", turnedInAt: new Date() },
        ]),
      ],
      categories,
      criteria: [{ id: "c-anec", categoryId: "anecdote" }],
      scores: [{ id: "s1", registrationId: "r1", criterionId: "c-anec" }],
    });
    const error = await remove(w, "p-anec").catch((e) => e);
    expect(error).toBeInstanceOf(ParticipationRuleError);
    expect(error.message).toContain("предадена работа");
    expect(w.participationsOf("r1")).toHaveLength(2);
    expect(w.deletedScores).toEqual([]);
  });

  test("is refused while another participation of the person requires its category", async () => {
    const w = world({
      registrations: [
        student("r1", "anecdote", [
          { id: "p-rec", categoryId: "recital" },
          { id: "p-group", categoryId: "group-recital" },
        ]),
      ],
      categories,
    });
    const error = await remove(w, "p-rec").catch((e) => e);
    expect(error).toBeInstanceOf(ParticipationRuleError);
    expect(w.participationsOf("r1")).toHaveLength(3);
  });

  test("an unknown participation, or another person's, is not found", async () => {
    const w = world({
      registrations: [
        student("r1", "recital"),
        student("r2", "recital", [{ id: "p2", categoryId: "anecdote" }]),
      ],
      categories,
    });
    for (const id of ["missing", "p2"]) {
      await expect(remove(w, id)).rejects.toBeInstanceOf(ParticipationNotFoundError);
    }
    expect(w.participationsOf("r2")).toHaveLength(2);
  });

  test("refuses a cancelled registration", async () => {
    const w = world({
      registrations: [
        student("r1", "recital", [{ id: "p", categoryId: "anecdote" }], {
          status: "cancelled_by_participant",
        }),
      ],
      categories,
    });
    await expect(remove(w, "p")).rejects.toBeInstanceOf(
      CancelledOperationalRegistrationError,
    );
  });
});

describe("removeParticipationFn and the desks' polls", () => {
  test("stamps the registration, since the removed row cannot say it changed", async () => {
    const w = world({
      registrations: [student("r1", "recital", [{ id: "p", categoryId: "anecdote" }])],
      categories: [category({ id: "recital" }), category({ id: "anecdote" })],
    });
    const before = new Date(0);
    const r1 = (await w.dependencies.registrationRepository.get("r1"))!;
    r1.updatedAt = before;
    await remove(w, "p");
    expect(r1.updatedAt.getTime()).toBeGreaterThan(before.getTime());
  });
});

describe("offeredCategoriesFn", () => {
  const offered = (w: ReturnType<typeof world>) =>
    offeredCategoriesFn(
      { eventId: EVENT, registrationId: "r1" },
      w.dependencies as never,
    ).then((list) => list.map((c) => c.name));
  const extra = (fields: Partial<Category> & { id: string; name: string }) =>
    category({ additionalOnly: true, ...fields });

  test("only „само допълнителна“ categories the person does not have yet", async () => {
    const w = world({
      registrations: [student("r1", "recital", [{ id: "p", categoryId: "held" }])],
      categories: [
        category({ id: "recital", name: "Рецитал" }),
        category({ id: "regular", name: "Обикновена" }),
        extra({ id: "held", name: "Вече има" }),
        extra({ id: "free", name: "Свободна" }),
      ],
    });
    expect(await offered(w)).toEqual(["Свободна"]);
  });

  test("not one closed to the role, or requiring a category the person lacks", async () => {
    const w = world({
      registrations: [student("r1", "recital")],
      categories: [
        category({ id: "recital", name: "Рецитал" }),
        category({ id: "poetry", name: "Поезия" }),
        extra({ id: "teachers", name: "За учители", allowedRoles: ["teacher"] }),
        extra({ id: "students", name: "За ученици", allowedRoles: ["student"] }),
        extra({ id: "needs-poetry", name: "Иска поезия", requiresCategoryId: "poetry" }),
        extra({ id: "needs-recital", name: "Иска рецитал", requiresCategoryId: "recital" }),
      ],
    });
    expect(await offered(w)).toEqual(["За ученици", "Иска рецитал"]);
  });

  test("not one whose grade brackets do not fit the student", async () => {
    const w = world({
      registrations: [student("r1", "recital", [], { grade: 5 })],
      categories: [
        category({ id: "recital", name: "Рецитал" }),
        extra({ id: "fits", name: "Подходяща" }),
        extra({ id: "older", name: "За големи" }),
      ],
      subcategories: [
        bracket("s1", "fits", 4, 7),
        bracket("s2", "older", 8, 12),
      ],
    });
    expect(await offered(w)).toEqual(["Подходяща"]);
  });
});

describe("listParticipationsFn", () => {
  test("lists the main one first with the category and division named", async () => {
    const w = world({
      registrations: [
        student("r1", "recital", [{ id: "p", categoryId: "anecdote" }]),
      ],
      categories: [
        category({ id: "recital", name: "Рецитал" }),
        category({ id: "anecdote", name: "Анекдот" }),
      ],
    });
    const list = await listParticipationsFn(
      { eventId: EVENT, registrationId: "r1" },
      w.dependencies as never,
    );
    expect(list.map((p) => [p.isMain, p.categoryName, p.subcategoryName])).toEqual([
      [true, "Рецитал", null],
      [false, "Анекдот", null],
    ]);
  });
});
