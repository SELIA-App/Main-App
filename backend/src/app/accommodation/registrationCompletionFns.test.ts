import { describe, expect, test } from "bun:test";
import { makeAccommodationDeps, registration } from "../../../tests/accommodation/fakes";
import { mainParticipation, type ParticipantProfile, type RegistrationCompletion } from "../../core";
import {
  applyCompletionFn,
  prepareCompletionFn,
  getRegistrationCompletionFn,
  InvalidCompletionError,
  resolveCompletion,
} from "./registrationCompletionFns";
import { CancelledOperationalRegistrationError } from "./logisticsFns";
import { AdditionalOnlyCategoryError } from "../category/mainCategoryRule";
import {
  CategoryHasNoLabelsError,
  CategoryLabelRequiredError,
  ForeignCategoryLabelError,
} from "../category/categoryLabelRule";

const eventId = "11111111-1111-4111-8111-111111111111";
const categoryId = "22222222-2222-4222-8222-222222222222";
const subcategoryId = "33333333-3333-4333-8333-333333333333";
const today = new Date("2026-10-14T12:00:00Z");
const category = { id: categoryId, eventId } as never;
const subcategories = [
  { id: subcategoryId, categoryId, minGrade: 10, maxGrade: 10 },
] as never;

const completion: RegistrationCompletion = {
  middleName: "Петров",
  birthdate: "2010-05-15",
  gender: "male",
  categoryId,
  grade: 10,
  tshirtSize: "m",
  tshirtGender: "male",
  diet: "omnivore",
  parentName: "Георги Иванов",
  parentPhoneNumber: "0888222222",
  guardianType: "teacher",
  guardianName: "Мария Иванова",
  guardianPhoneNumber: "0888000000",
};

const target = {
  eventId,
  accommodationType: "organized" as const,
  guardianType: "teacher" as const,
  guardianSubject: "teacher-1",
};
const noProfile = { middleName: null, birthdate: null, gender: null };

function resolve(
  overrides: Partial<RegistrationCompletion> = {},
  context: Partial<Parameters<typeof resolveCompletion>[1]> = {},
) {
  return resolveCompletion(
    { ...completion, ...overrides },
    {
      registration: target,
      profile: noProfile,
      category,
      subcategories,
      labels: [],
      today,
      ...context,
    },
  );
}

describe("resolveCompletion", () => {
  test("writes the registration's fields and the profile fields it lacked", () => {
    expect(resolve()).toEqual({
      profile: { middleName: "Петров", birthdate: "2010-05-15", gender: "male" },
      participation: { categoryId, subcategoryId, categoryLabelId: null },
      registration: {
        grade: 10,
        tshirtSize: "m",
        tshirtGender: "male",
        diet: "omnivore",
        parentName: "Георги Иванов",
        parentPhoneNumber: "0888222222",
        guardianType: "teacher",
        guardianName: "Мария Иванова",
        guardianPhoneNumber: "0888000000",
        guardianSubject: "teacher-1",
      },
    });
  });

  test("never overwrites a profile field the profile has", () => {
    const resolved = resolve(
      { birthdate: "2011-01-01", gender: "female" },
      { profile: { middleName: null, birthdate: "2010-01-01", gender: "male" } },
    );
    expect(resolved.profile).toEqual({ middleName: "Петров" });
  });

  test("asks for every profile field the profile lacks", () => {
    expect(() => resolve({ birthdate: undefined })).toThrow(InvalidCompletionError);
  });

  test("keeps the Portal's rules: age, standalone, companion, subcategory, diet", () => {
    expect(() => resolve({ birthdate: "2006-10-14" })).toThrow(/20/);
    expect(() =>
      resolve({ guardianType: "standalone", birthdate: "2008-10-15" }),
    ).toThrow(/18/);
    expect(
      resolve({ guardianType: "standalone", birthdate: "2008-10-14" }).registration,
    ).toMatchObject({ guardianType: "standalone", guardianName: null, guardianSubject: null });
    expect(() => resolve({ guardianName: null })).toThrow(InvalidCompletionError);
    expect(() => resolve({ grade: 9 })).toThrow(InvalidCompletionError);
    expect(() =>
      resolve({}, { category: { id: categoryId, eventId: "other" } as never }),
    ).toThrow(InvalidCompletionError);
    expect(() => resolve({ diet: null })).toThrow(InvalidCompletionError);
    expect(
      resolve(
        { diet: "vegetarian" },
        { registration: { ...target, accommodationType: "personal" } },
      ).registration.diet,
    ).toBeNull();
  });
});

describe("resolveCompletion: „само допълнителна“", () => {
  const onlyAdditional = {
    id: categoryId,
    eventId,
    name: "Групов рецитал",
    additionalOnly: true,
  } as never;

  test("such a category is not accepted as the main one", () => {
    expect(() => resolve({}, { category: onlyAdditional })).toThrow(
      AdditionalOnlyCategoryError,
    );
  });

  test("the category the registration already has is left alone", () => {
    expect(
      resolve({}, { category: onlyAdditional, currentCategoryId: categoryId })
        .participation,
    ).toEqual({ categoryId, subcategoryId, categoryLabelId: null });
  });
});

function setup(categoryLabels: ({ id: string } & Record<string, unknown>)[] = []) {
  const student = registration({
    id: "r1",
    eventId,
    logtoSubject: "student-1",
    guardianType: "teacher",
  });
  const deps = makeAccommodationDeps({
    registrations: [student],
    categories: [{ id: categoryId, eventId, name: "Информатика", slug: "inf" }],
    categoryLabels,
    subcategories: [
      { id: subcategoryId, categoryId, name: "10 клас", minGrade: 10, maxGrade: 10 },
    ],
  });
  const profile: ParticipantProfile = {
    id: "student-1",
    email: "s@example.com",
    phone: "359888123456",
    name: "Иван Иванов",
    givenName: "Иван",
    middleName: null,
    familyName: "Иванов",
    birthdate: "2010-05-15",
    gender: "other",
    username: null,
    githubUsername: null,
    discordId: null,
    avatar: null,
    customData: {},
  };
  deps.dependencies.participantDirectory.findByIdFresh = async () => profile;
  return { ...deps, student };
}

/** The route's flow: validate and write the profile, then the database writes. */
async function complete(
  payload: Parameters<typeof prepareCompletionFn>[0],
  dependencies: any,
) {
  const prepared = await prepareCompletionFn(payload, dependencies);
  return dependencies.unitOfWork.run((scope: unknown) =>
    applyCompletionFn(prepared, scope as never),
  );
}

describe("completing a registration", () => {
  test("fills in the profile's gaps, renames with the middle name and saves the registration", async () => {
    const { dependencies, stores } = setup();
    const patches: unknown[] = [];
    const renames: unknown[] = [];
    dependencies.participantDirectory.patchById = async (_: string, fields: unknown) => {
      patches.push(fields);
      return true;
    };
    dependencies.participantDirectory.renameById = async (_: string, names: unknown) => {
      renames.push(names);
      return true;
    };

    await complete(
      { eventId, registrationId: "r1", completion, now: today },
      dependencies,
    );

    expect(patches).toEqual([{ middleName: "Петров", gender: "male" }]);
    expect(renames).toEqual([
      { name: "Иван Петров Иванов", givenName: "Иван", familyName: "Иванов" },
    ]);
    const saved = await stores.registrations.get("r1");
    expect(mainParticipation(saved as never)).toMatchObject({
      categoryId,
      subcategoryId,
    });
    expect(saved).toMatchObject({
      grade: 10,
      parentPhoneNumber: "0888222222",
    });
  });

  test("refuses a cancelled registration", async () => {
    const { dependencies, stores } = setup();
    await stores.registrations.update("r1", { status: "cancelled_by_admin" });
    await expect(
      complete(
        { eventId, registrationId: "r1", completion, now: today },
        dependencies,
      ),
    ).rejects.toThrow(CancelledOperationalRegistrationError);
  });
});

describe("getRegistrationCompletionFn", () => {
  test("shows the profile's own values, null where the form must ask", async () => {
    const { dependencies } = setup();
    const view = await getRegistrationCompletionFn(
      { eventId, registrationId: "r1" },
      dependencies,
    );
    expect(view.profile).toEqual({
      givenName: "Иван",
      middleName: null,
      familyName: "Иванов",
      birthdate: "2010-05-15",
      gender: null,
    });
    expect(view.registration).toMatchObject({
      guardianType: "teacher",
      accommodationType: "organized",
    });
  });
});

describe("completing a registration with a „само допълнителна“ category", () => {
  test("is refused before anything is written, the profile included", async () => {
    const { dependencies, student } = setup();
    await dependencies.categoryRepository.update(categoryId, {
      additionalOnly: true,
    } as never);
    const patches: unknown[] = [];
    dependencies.participantDirectory.patchById = async (_: string, fields: unknown) => {
      patches.push(fields);
      return true;
    };

    await expect(
      complete({ eventId, registrationId: "r1", completion, now: today }, dependencies),
    ).rejects.toBeInstanceOf(AdditionalOnlyCategoryError);

    expect(patches).toEqual([]);
    expect(mainParticipation(student as never).categoryId).not.toBe(categoryId);
  });

  test("a registration that already has it can be completed again", async () => {
    const { dependencies, stores } = setup();
    await dependencies.categoryRepository.update(categoryId, {
      additionalOnly: true,
    } as never);
    await dependencies.participationRepository.updateMain("r1", { categoryId });

    await complete({ eventId, registrationId: "r1", completion, now: today }, dependencies);

    const saved = await stores.registrations.get("r1");
    expect(mainParticipation(saved as never).categoryId).toBe(categoryId);
  });
});

describe("completing a registration in a category with labels", () => {
  const design = "44444444-4444-4444-8444-444444444441";
  const concept = "44444444-4444-4444-8444-444444444442";
  const foreign = "44444444-4444-4444-8444-444444444443";
  const labels = [
    { id: design, categoryId, name: "Дизайн", sortOrder: 0 },
    { id: concept, categoryId, name: "Концепция", sortOrder: 1 },
  ];
  const labelled = (categoryLabelId?: string | null) => ({
    eventId,
    registrationId: "r1",
    completion: { ...completion, categoryLabelId },
    now: today,
  });

  test("a label of the category is required and saved with the category", async () => {
    const { dependencies, stores } = setup(labels);
    await expect(complete(labelled(), dependencies)).rejects.toBeInstanceOf(
      CategoryLabelRequiredError,
    );
    await complete(labelled(concept), dependencies);
    const saved = await stores.registrations.get("r1");
    expect(mainParticipation(saved as never)).toMatchObject({
      categoryId,
      categoryLabelId: concept,
    });
  });

  test("a label of another category is refused before anything is written", async () => {
    const { dependencies } = setup(labels);
    const patches: unknown[] = [];
    dependencies.participantDirectory.patchById = async (_: string, fields: unknown) => {
      patches.push(fields);
      return true;
    };
    await expect(complete(labelled(foreign), dependencies)).rejects.toBeInstanceOf(
      ForeignCategoryLabelError,
    );
    expect(patches).toEqual([]);
  });

  test("a category without labels takes none", async () => {
    const { dependencies } = setup();
    await expect(complete(labelled(design), dependencies)).rejects.toBeInstanceOf(
      CategoryHasNoLabelsError,
    );
    await complete(labelled(null), dependencies);
  });

  test("the form starts from the label the registration has", async () => {
    const { dependencies } = setup(labels);
    await dependencies.participationRepository.updateMain("r1", {
      categoryLabelId: design,
    });
    const view = await getRegistrationCompletionFn(
      { eventId, registrationId: "r1" },
      dependencies,
    );
    expect(view.registration.categoryLabelId).toBe(design);
  });
});
