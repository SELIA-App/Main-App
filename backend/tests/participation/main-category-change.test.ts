import { describe, expect, test } from "bun:test";
import { updateMyRegistrationFn } from "../../src/app/registration/myRegistrationFns";
import { updateRegistrationFn } from "../../src/app/registration/updateRegistrationFn";
import {
  MainCategoryChangeAffectsParticipationsError,
  MainCategoryChangeBlockedError,
  MainCategoryHasWorkError,
} from "../../src/app/participation/mainCategoryChange";
import {
  AdditionalOnlyCategoryError,
  NonStudentMainCategoryError,
} from "../../src/app/category/mainCategoryRule";
import {
  ParticipationNotFoundError,
  ParticipationRuleError,
} from "../../src/app/participation/participationFns";
import { mainParticipation } from "../../src/core";
import { category, student, world } from "./participation-world";

const categories = [
  category({ id: "recital", name: "Рецитал" }),
  category({ id: "poetry", name: "Поезия" }),
  category({ id: "group-recital", name: "Групов рецитал", requiresCategoryId: "recital" }),
  category({ id: "duet", name: "Дует", requiresCategoryId: "group-recital" }),
  category({ id: "anecdote", name: "Анекдот" }),
  category({ id: "only-extra", name: "Само допълнителна", additionalOnly: true }),
];

function edit(
  w: ReturnType<typeof world>,
  input: Record<string, unknown>,
  id = "r1",
) {
  return updateRegistrationFn({ id, input } as never, {
    ...w.dependencies,
    transportOptionGroupRepository: { listByEvent: async () => [] },
    busAssignmentRepository: { deleteByRegistrations: async () => {} },
    roomAssignmentRepository: { deleteByRegistrations: async () => {} },
  } as never);
}

const mainOf = (w: ReturnType<typeof world>, id = "r1") =>
  mainParticipation(w.registrations.find((r) => r.id === id)!);

describe("updateRegistrationFn: changing the main category", () => {
  test("with nothing depending on the old category it just changes", async () => {
    const w = world({
      registrations: [student("r1", "recital", [{ id: "p-anec", categoryId: "anecdote" }])],
      categories,
    });
    await edit(w, { categoryId: "poetry" });
    expect(mainOf(w).categoryId).toBe("poetry");
    expect(w.participationsOf("r1")).toHaveLength(2);
  });

  test("answers 409 with all the participations when some depend on the old main category", async () => {
    const w = world({
      registrations: [
        student("r1", "recital", [
          { id: "p-group", categoryId: "group-recital" },
          { id: "p-anec", categoryId: "anecdote" },
        ]),
      ],
      categories,
    });

    const error = await edit(w, { categoryId: "poetry" }).catch((e) => e);

    expect(error).toBeInstanceOf(MainCategoryChangeAffectsParticipationsError);
    expect(error.status).toBe(409);
    expect(error.issues.code).toBe("main_category_change_affects_participations");
    expect(error.issues.affectedParticipationIds).toEqual(["p-group"]);
    expect(
      error.issues.participations.map((p: { id: string; isMain: boolean; categoryName: string; affected: boolean }) => [
        p.id,
        p.isMain,
        p.categoryName,
        p.affected,
      ]),
    ).toEqual([
      ["r1-main", true, "Рецитал", false],
      ["p-group", false, "Групов рецитал", true],
      ["p-anec", false, "Анекдот", false],
    ]);
    // Nothing was written.
    expect(mainOf(w).categoryId).toBe("recital");
    expect(w.participationsOf("r1")).toHaveLength(3);
  });

  test("with the affected participations listed for removal it removes them, with their scores, and changes", async () => {
    const w = world({
      registrations: [
        student("r1", "recital", [
          { id: "p-group", categoryId: "group-recital" },
          { id: "p-anec", categoryId: "anecdote" },
        ]),
      ],
      categories,
      criteria: [{ id: "c-group", categoryId: "group-recital" }],
      scores: [{ id: "s1", registrationId: "r1", criterionId: "c-group" }],
    });

    await edit(w, { categoryId: "poetry", removeParticipationIds: ["p-group"] });

    expect(mainOf(w).categoryId).toBe("poetry");
    expect(w.participationsOf("r1").map((p) => p.id)).toEqual(["r1-main", "p-anec"]);
    expect(w.deletedScores).toEqual(["s1"]);
  });

  test("is refused (409) while the main participation is turned in, and nothing changes", async () => {
    const w = world({
      registrations: [student("r1", "recital", [], {})],
      categories,
    });
    await w.dependencies.participationRepository.updateMain("r1", { turnedInAt: new Date() });

    const error = await edit(w, { categoryId: "poetry" }).catch((e) => e);

    expect(error).toBeInstanceOf(MainCategoryHasWorkError);
    expect(error.status).toBe(409);
    expect(error.message).toContain("махнете предаването");
    expect(mainOf(w).categoryId).toBe("recital");
  });

  test("is refused (409) while the main category has scores, though not turned in", async () => {
    const w = world({
      registrations: [student("r1", "recital", [])],
      categories,
      criteria: [{ id: "c-recital", categoryId: "recital" }],
      scores: [{ id: "s1", registrationId: "r1", criterionId: "c-recital" }],
    });

    await expect(edit(w, { categoryId: "poetry" })).rejects.toBeInstanceOf(
      MainCategoryHasWorkError,
    );
    expect(mainOf(w).categoryId).toBe("recital");
  });

  test("an additional turn-in or scores in another category do not block it", async () => {
    const w = world({
      registrations: [
        student("r1", "recital", [{ id: "p-anec", categoryId: "anecdote", turnedInAt: new Date() }]),
      ],
      categories,
      criteria: [{ id: "c-anec", categoryId: "anecdote" }],
      scores: [{ id: "s1", registrationId: "r1", criterionId: "c-anec" }],
    });

    await edit(w, { categoryId: "poetry" });

    expect(mainOf(w).categoryId).toBe("poetry");
  });

  test("a chain is judged as a whole: removing a link its dependant needs is a 409 too", async () => {
    const w = world({
      registrations: [
        student("r1", "recital", [
          { id: "p-group", categoryId: "group-recital" },
          { id: "p-duet", categoryId: "duet" },
        ]),
      ],
      categories,
    });
    const error = await edit(w, {
      categoryId: "poetry",
      removeParticipationIds: ["p-group"],
    }).catch((e) => e);
    expect(error).toBeInstanceOf(MainCategoryChangeAffectsParticipationsError);
    expect(error.issues.affectedParticipationIds).toEqual(["p-duet"]);

    await edit(w, {
      categoryId: "poetry",
      removeParticipationIds: ["p-group", "p-duet"],
    });
    expect(w.participationsOf("r1").map((p) => p.id)).toEqual(["r1-main"]);
  });

  test("a participation that is turned in cannot be removed by the edit, and nothing changes", async () => {
    const w = world({
      registrations: [
        student("r1", "recital", [
          { id: "p-group", categoryId: "group-recital", turnedInAt: new Date() },
        ]),
      ],
      categories,
    });
    const error = await edit(w, {
      categoryId: "poetry",
      removeParticipationIds: ["p-group"],
    }).catch((e) => e);
    expect(error).toBeInstanceOf(ParticipationRuleError);
    expect(mainOf(w).categoryId).toBe("recital");
  });

  test("the main participation, or someone else's, cannot be named for removal", async () => {
    const w = world({
      registrations: [
        student("r1", "recital"),
        student("r2", "recital", [{ id: "p2", categoryId: "anecdote" }]),
      ],
      categories,
    });
    await expect(
      edit(w, { categoryId: "poetry", removeParticipationIds: ["r1-main"] }),
    ).rejects.toBeInstanceOf(ParticipationRuleError);
    await expect(
      edit(w, { categoryId: "poetry", removeParticipationIds: ["p2"] }),
    ).rejects.toBeInstanceOf(ParticipationNotFoundError);
    expect(mainOf(w).categoryId).toBe("recital");
  });

  test("the removal list is not written to the registration", async () => {
    const w = world({
      registrations: [student("r1", "recital", [{ id: "p-anec", categoryId: "anecdote" }])],
      categories,
    });
    const registration = await edit(w, { removeParticipationIds: ["p-anec"] });
    expect(registration).not.toHaveProperty("removeParticipationIds");
    expect(w.participationsOf("r1")).toHaveLength(1);
  });

  test("an unrelated edit is not blamed for requirements that were already unmet", async () => {
    const w = world({
      registrations: [student("r1", "poetry", [{ id: "p-group", categoryId: "group-recital" }])],
      categories,
    });
    await edit(w, { categoryId: "anecdote" });
    expect(mainOf(w).categoryId).toBe("anecdote");
  });

  test("an unchanged category is not a change", async () => {
    const w = world({
      registrations: [
        student("r1", "recital", [{ id: "p-group", categoryId: "group-recital" }]),
      ],
      categories,
    });
    await edit(w, { categoryId: "recital" });
    expect(w.participationsOf("r1")).toHaveLength(2);
  });

  test("the new main category must not be one the person holds as additional", async () => {
    const w = world({
      registrations: [student("r1", "recital", [{ id: "p-anec", categoryId: "anecdote" }])],
      categories,
    });
    await expect(edit(w, { categoryId: "anecdote" })).rejects.toBeInstanceOf(
      ParticipationRuleError,
    );
  });

  test("a „само допълнителна“ category is refused as main; an unchanged legacy value is not", async () => {
    const w = world({
      registrations: [student("r1", "recital"), student("r2", "only-extra")],
      categories,
    });
    await expect(edit(w, { categoryId: "only-extra" })).rejects.toBeInstanceOf(
      AdditionalOnlyCategoryError,
    );
    expect(mainOf(w).categoryId).toBe("recital");

    // An unrelated edit, and the same category sent again, pass.
    await edit(w, { tshirtSize: "l" }, "r2");
    await edit(w, { categoryId: "only-extra", tshirtSize: "m" }, "r2");
    expect(mainOf(w, "r2").categoryId).toBe("only-extra");
  });
});

describe("updateMyRegistrationFn: changing one's own main category", () => {
  const complete = {
    participationRole: "student",
    schoolId: "00000000-0000-4000-8000-000000000003",
    region: "София-град",
    settlement: "София",
    tshirtSize: "m",
    tshirtGender: "female",
    transportationType: "personal",
    transportationOptions: null,
    accommodationType: "personal",
    guardianType: "parent",
    parentName: "Мария Петрова",
    parentPhoneNumber: "0888123456",
    subcategoryId: "00000000-0000-4000-8000-0000000000aa",
    payment: null,
  };

  function own(w: ReturnType<typeof world>, input: Record<string, unknown>) {
    return updateMyRegistrationFn(
      { subject: "user-1", eventId: "event-1", input } as never,
      {
        ...w.dependencies,
        registrationRepository: {
          ...w.dependencies.registrationRepository,
          findBySubjectAndEvent: async () => w.registrations[0],
        },
        transportOptionGroupRepository: { listByEvent: async () => [] },
      } as never,
    );
  }

  const CAT_A = "00000000-0000-4000-8000-0000000000a1";
  const CAT_B = "00000000-0000-4000-8000-0000000000b1";
  const CAT_X = "00000000-0000-4000-8000-0000000000c1";
  const CAT_ONLY = "00000000-0000-4000-8000-0000000000d1";
  const cats = [
    category({ id: CAT_A }),
    category({ id: CAT_B }),
    category({ id: CAT_X, requiresCategoryId: CAT_A }),
    category({ id: CAT_ONLY, additionalOnly: true, name: "Допълнителна" }),
  ];

  const reg = (extra: { id: string; categoryId: string }[] = []) =>
    student("r1", CAT_A, extra, { ...complete, logtoSubject: "user-1" } as never);

  test("is refused while an additional participation depends on the current main category", async () => {
    const w = world({ registrations: [reg([{ id: "p", categoryId: CAT_X }])], categories: cats });
    await expect(own(w, { categoryId: CAT_B })).rejects.toBeInstanceOf(
      MainCategoryChangeBlockedError,
    );
    expect(mainOf(w).categoryId).toBe(CAT_A);
  });

  test("is refused (409) while the main participation is turned in, in words for the participant", async () => {
    const w = world({ registrations: [reg()], categories: cats });
    await w.dependencies.participationRepository.updateMain(w.registrations[0]!.id, {
      turnedInAt: new Date(),
    });
    const error = await own(w, { categoryId: CAT_B }).catch((e) => e);
    expect(error).toBeInstanceOf(MainCategoryHasWorkError);
    expect(error.status).toBe(409);
    expect(error.message).toContain("Свържете се с организаторите");
    expect(error.message).not.toContain("махнете");
    expect(mainOf(w).categoryId).toBe(CAT_A);
  });

  test("is refused (409) while the main category has scores", async () => {
    const w = world({
      registrations: [reg()],
      categories: cats,
      criteria: [{ id: "c-a", categoryId: CAT_A }],
      scores: [{ id: "s1", registrationId: "r1", criterionId: "c-a" }],
    });
    await expect(own(w, { categoryId: CAT_B })).rejects.toBeInstanceOf(MainCategoryHasWorkError);
    expect(mainOf(w).categoryId).toBe(CAT_A);
  });

  test("an unchanged category is not blocked by a turn-in", async () => {
    const w = world({ registrations: [reg()], categories: cats });
    await w.dependencies.participationRepository.updateMain(w.registrations[0]!.id, {
      turnedInAt: new Date(),
    });
    await own(w, { categoryId: CAT_A });
    expect(mainOf(w).categoryId).toBe(CAT_A);
  });

  test("goes through when nothing depends on it", async () => {
    const w = world({ registrations: [reg()], categories: cats });
    await own(w, { categoryId: CAT_B });
    expect(mainOf(w).categoryId).toBe(CAT_B);
  });

  test("a non-student cannot give themselves a main category, nor a student turn into one while holding it", async () => {
    const teacher = world({
      registrations: [
        student("r1", null, [], { ...complete, participationRole: "teacher", logtoSubject: "user-1" } as never),
      ],
      categories: cats,
    });
    await expect(own(teacher, { categoryId: CAT_B })).rejects.toBeInstanceOf(
      NonStudentMainCategoryError,
    );
    const pupil = world({ registrations: [reg()], categories: cats });
    await expect(own(pupil, { participationRole: "teacher" })).rejects.toBeInstanceOf(
      NonStudentMainCategoryError,
    );
    expect(mainOf(pupil).categoryId).toBe(CAT_A);
  });

  test("a „само допълнителна“ category is refused", async () => {
    const w = world({ registrations: [reg()], categories: cats });
    await expect(own(w, { categoryId: CAT_ONLY })).rejects.toBeInstanceOf(
      AdditionalOnlyCategoryError,
    );
  });

  test("an unrelated edit passes even with dependent participations", async () => {
    const w = world({ registrations: [reg([{ id: "p", categoryId: CAT_X }])], categories: cats });
    await own(w, { tshirtSize: "l" });
    expect(w.participationsOf("r1")).toHaveLength(2);
  });
});

describe("only a student has a main category", () => {
  test("staff cannot give a non-student a main category", async () => {
    const w = world({
      registrations: [student("r1", null, [], { participationRole: "teacher" })],
      categories,
    });
    const error = await edit(w, { categoryId: "recital" }).catch((e) => e);
    expect(error).toBeInstanceOf(NonStudentMainCategoryError);
    expect(error.status).toBe(400);
    expect(mainOf(w).categoryId).toBeNull();
  });

  test("changing the role to a non-student is refused while the main participation has a category", async () => {
    const w = world({ registrations: [student("r1", "recital")], categories });
    const error = await edit(w, { participationRole: "teacher" }).catch((e) => e);
    expect(error).toBeInstanceOf(NonStudentMainCategoryError);
    expect(error.message).toContain("Първо я премахнете");
    expect(w.registrations[0]!.participationRole).toBe("student");
    expect(mainOf(w).categoryId).toBe("recital");
  });

  test("the role changes once the category is cleared in the same edit", async () => {
    const w = world({ registrations: [student("r1", "recital")], categories });
    await edit(w, { participationRole: "teacher", categoryId: null });
    expect(w.registrations[0]!.participationRole).toBe("teacher");
    expect(mainOf(w).categoryId).toBeNull();
  });

  test("an unrelated edit of a non-student who still holds a category does not fail", async () => {
    const w = world({
      registrations: [student("r1", "recital", [], { participationRole: "teacher" })],
      categories,
    });
    await edit(w, { diet: "vegetarian" });
    expect(mainOf(w).categoryId).toBe("recital");
  });
});
