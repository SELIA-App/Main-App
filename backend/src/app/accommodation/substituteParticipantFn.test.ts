import { describe, expect, test } from "bun:test";
import { makeAccommodationDeps, registration } from "../../../tests/accommodation/fakes";
import {
  CoachMismatchError,
  NewcomerAccountExistsError,
  SourceAlreadyArrivedError,
  SourceTurnedInError,
  SourceAlreadyBoardedError,
  findSubstitutionNewcomerFn,
  substituteParticipantFn,
  type SubstituteParticipantPayload,
} from "./substituteParticipantFn";
import { InvalidCompletionError } from "./registrationCompletionFns";
import { AdditionalOnlyCategoryError } from "../category/mainCategoryRule";
import { CategoryLabelRequiredError } from "../category/categoryLabelRule";
import { RegistrationConflictError } from "../registration/createRegistrationFn";
import {
  InvalidSubstitutionError,
  mainParticipation,
  parseSubstitutionSnapshot,
  type ParticipantProfile,
  type RegistrationCompletion,
} from "../../core";

const eventId = "11111111-1111-4111-8111-111111111111";
const categoryId = "22222222-2222-4222-8222-222222222222";
const subcategoryId = "33333333-3333-4333-8333-333333333333";
const busId = "44444444-4444-4444-8444-444444444444";
const otherBusId = "55555555-5555-4555-8555-555555555555";
const sourceRegId = "66666666-6666-4666-8666-666666666666";
const now = new Date("2026-10-14T12:00:00Z");

function baseSetup({
  onCoach = true,
  labels = [],
}: { onCoach?: boolean; labels?: ({ id: string } & Record<string, unknown>)[] } = {}) {
  const source = registration({
    id: sourceRegId,
    eventId,
    participationRole: "student",
    status: "confirmed",
    turnedInAt: null,
    grade: 10,
    categoryId,
    guardianType: "teacher",
    guardianName: "Мария Иванова",
    guardianPhoneNumber: "0888000000",
    tshirtSize: "l",
    tshirtGender: "male",
    diet: "vegetarian",
    parentName: "Петър Петров",
    parentPhoneNumber: "0888111111",
    logtoSubject: "source-user",
  });

  const { stores, dependencies } = makeAccommodationDeps({
    registrations: [source],
    buses: [
      { id: busId, eventId, name: "Автобус 1" },
      { id: otherBusId, eventId, name: "Автобус 2" },
    ],
    busAssignments: onCoach
      ? [{ id: "ba-1", eventId, registrationId: sourceRegId, busId, source: "manual", pinned: false }]
      : [],
    categories: [{ id: categoryId, eventId, name: "Информатика", slug: "inf" }],
    categoryLabels: labels,
    subcategories: [
      { id: subcategoryId, categoryId, name: "10 клас", minGrade: 10, maxGrade: 10 },
    ],
  });

  return { stores, dependencies, source };
}

function profile(overrides: Partial<ParticipantProfile> = {}): ParticipantProfile {
  return {
    id: "existing-user",
    email: "existing@example.com",
    phone: "359888777777",
    name: "Иван Иванов",
    givenName: "Иван",
    middleName: null,
    familyName: "Иванов",
    birthdate: null,
    gender: null,
    username: null,
    githubUsername: null,
    discordId: null,
    avatar: null,
    customData: {},
    ...overrides,
  };
}

const newcomer = {
  email: "new@example.com",
  phone: "0888123456",
  givenName: "Иван",
  familyName: "Иванов",
};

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

const onCoach = (
  overrides: Partial<SubstituteParticipantPayload> = {},
): SubstituteParticipantPayload => ({
  eventId,
  sourceRegistrationId: sourceRegId,
  actorSubject: "staff-1",
  at: "coach",
  expectedBusId: busId,
  newcomer,
  now,
  ...overrides,
});

const atRegistry = (
  overrides: Partial<SubstituteParticipantPayload> = {},
): SubstituteParticipantPayload =>
  onCoach({ at: "registry", expectedBusId: null, completion, ...overrides });

describe("substituteParticipantFn on the coach", () => {
  test("a new account gets only the two names; the newcomer boards and the rest waits", async () => {
    const { dependencies, stores } = baseSetup();
    let createdWith: unknown;
    const create = dependencies.participantDirectory.createUser;
    dependencies.participantDirectory.createUser = async (input: Parameters<typeof create>[0]) => {
      createdWith = input;
      return create(input);
    };

    const result = await substituteParticipantFn(onCoach(), dependencies);

    expect(createdWith).toEqual({
      email: "new@example.com",
      phone: "359888123456",
      profile: { givenName: "Иван", familyName: "Иванов" },
    });
    const participants = await stores.participants.getAll();
    expect(participants[0]?.code).toBe(result.participantCode);
    expect(result.boardedAt).toEqual(now);
    expect(result.arrivedAt).toBeNull();

    const replacement = await stores.registrations.get(result.replacementRegistrationId);
    expect(mainParticipation(replacement as never)).toMatchObject({
      categoryId: null,
      subcategoryId: null,
    });
    expect(replacement).toMatchObject({
      code: result.participantCode,
      status: "confirmed",
      grade: null,
      tshirtSize: null,
      tshirtGender: null,
      diet: null,
      parentName: null,
      parentPhoneNumber: null,
      guardianType: "teacher",
      guardianName: "Мария Иванова",
    });

    const source = await stores.registrations.get(sourceRegId);
    expect(source?.status).toBe("cancelled_by_admin");
    expect(source?.cancellationReason).toContain(
      `Заменен от Иван Иванов (${result.participantCode}) [ref:${result.replacementRegistrationId};bus:${busId}|`,
    );

    expect(
      await dependencies.busAssignmentRepository.findByRegistration(
        result.replacementRegistrationId,
      ),
    ).toMatchObject({ busId, source: "manual", pinned: true });
    const logistics = await dependencies.participantLogisticsRepository.findByRegistration(
      result.replacementRegistrationId,
    );
    expect(logistics?.boardedAt).toEqual(now);
  });

  test("a found account keeps its code and its profile is not written", async () => {
    const { dependencies, stores } = baseSetup();
    await stores.participants.create({
      id: "existing-user",
      logtoSubject: "existing-user",
      code: "77777",
    });
    dependencies.participantDirectory.findByIdFresh = async () => profile();
    let writes = 0;
    dependencies.participantDirectory.createUser = async () => {
      writes += 1;
      throw new Error("must not create");
    };
    dependencies.participantDirectory.patchById = async () => {
      writes += 1;
      return true;
    };

    const result = await substituteParticipantFn(
      onCoach({ newcomer: { subject: "existing-user" } }),
      dependencies,
    );

    expect(result.participantCode).toBe("77777");
    expect(writes).toBe(0);
  });

  test("another coach than the screen saw is refused", async () => {
    const { dependencies } = baseSetup();
    await expect(
      substituteParticipantFn(onCoach({ expectedBusId: otherBusId }), dependencies),
    ).rejects.toThrow(CoachMismatchError);
  });

  test("a new account whose e-mail or phone is taken is refused before any write", async () => {
    const { dependencies, stores } = baseSetup();
    dependencies.participantDirectory.findByIdentifiers = async () => [profile()];
    await expect(substituteParticipantFn(onCoach(), dependencies)).rejects.toThrow(
      NewcomerAccountExistsError,
    );
    expect((await stores.registrations.getAll()).length).toBe(1);
  });

  test("the absent participant themselves, or someone already registered, cannot take the place", async () => {
    const { dependencies, stores } = baseSetup();
    dependencies.participantDirectory.findByIdFresh = async () =>
      profile({ id: "source-user" });
    await expect(
      substituteParticipantFn(onCoach({ newcomer: { subject: "source-user" } }), dependencies),
    ).rejects.toThrow(InvalidSubstitutionError);

    await stores.registrations.create(
      registration({ id: "other", eventId, logtoSubject: "existing-user" }),
    );
    dependencies.participantDirectory.findByIdFresh = async () => profile();
    await expect(
      substituteParticipantFn(onCoach({ newcomer: { subject: "existing-user" } }), dependencies),
    ).rejects.toThrow(RegistrationConflictError);
  });

  test("an already-boarded source needs confirmBoarded", async () => {
    const { dependencies, stores } = baseSetup();
    await dependencies.participantLogisticsRepository.upsertState({
      eventId,
      registrationId: sourceRegId,
      boardedAt: now,
      willAttend: true,
    });
    await expect(substituteParticipantFn(onCoach(), dependencies)).rejects.toThrow(
      SourceAlreadyBoardedError,
    );
    const result = await substituteParticipantFn(
      onCoach({ confirmBoarded: true }),
      dependencies,
    );
    const source = await stores.registrations.get(sourceRegId);
    expect(source?.cancellationReason).toContain(";boarded_override:true]");
    const sourceLogistics =
      await dependencies.participantLogisticsRepository.findByRegistration(sourceRegId);
    expect(sourceLogistics?.boardedAt).toBeNull();
    expect(sourceLogistics?.willAttend).toBe(false);
    expect(result.boardedAt).toEqual(now);
  });

  test("an absent participant who has arrived cannot be replaced, and the error says who", async () => {
    const { dependencies } = baseSetup();
    await dependencies.participantLogisticsRepository.upsertState({
      eventId,
      registrationId: sourceRegId,
      arrivedAt: now,
      willAttend: true,
    });
    const attempt = substituteParticipantFn(onCoach({ confirmBoarded: true }), dependencies);
    await expect(attempt).rejects.toThrow(SourceAlreadyArrivedError);
    await expect(attempt).rejects.toThrow(/Отсъстващият ученик/);
  });

  test("a participant who has turned in cannot be replaced", async () => {
    const { dependencies } = baseSetup();
    await dependencies.participationRepository.updateMain(sourceRegId, { turnedInAt: now });
    const attempt = substituteParticipantFn(onCoach(), dependencies);
    await expect(attempt).rejects.toThrow(SourceTurnedInError);
    await expect(attempt).rejects.toThrow(/предал/);
  });

  test("a turn-in on an additional participation refuses too", async () => {
    const { dependencies } = baseSetup();
    await dependencies.participationRepository.create({
      registrationId: sourceRegId,
      isMain: false,
      categoryId: "00000000-0000-4000-8000-0000000000aa",
      turnedInAt: now,
    });
    await expect(substituteParticipantFn(onCoach(), dependencies)).rejects.toThrow(
      SourceTurnedInError,
    );
  });

  test("an additional turn-in that appears between the read and the transaction also refuses", async () => {
    const { dependencies } = baseSetup();
    const real = dependencies.unitOfWork.run.bind(dependencies.unitOfWork);
    const unitOfWork = {
      run: async (fn: never, options?: never) => {
        await dependencies.participationRepository.create({
          registrationId: sourceRegId,
          isMain: false,
          categoryId: "00000000-0000-4000-8000-0000000000aa",
          turnedInAt: now,
        });
        return real(fn, options);
      },
    };
    await expect(
      substituteParticipantFn(onCoach(), { ...dependencies, unitOfWork } as never),
    ).rejects.toThrow(SourceTurnedInError);
  });

  test("a turn-in that appears between the read and the transaction also refuses", async () => {
    const { dependencies } = baseSetup();
    const real = dependencies.unitOfWork.run.bind(dependencies.unitOfWork);
    const unitOfWork = {
      run: async (fn: never, options?: never) => {
        await dependencies.participationRepository.updateMain(sourceRegId, { turnedInAt: now });
        return real(fn, options);
      },
    };
    const attempt = substituteParticipantFn(onCoach(), {
      ...dependencies,
      unitOfWork,
    } as never);
    await expect(attempt).rejects.toThrow(SourceTurnedInError);
  });

  test("a found account without its two names gets them; names it has are kept", async () => {
    const { dependencies } = baseSetup();
    dependencies.participantDirectory.findByIdFresh = async () =>
      profile({ name: "user12345", givenName: null, familyName: "Иванов" });
    const renames: unknown[] = [];
    dependencies.participantDirectory.renameById = async (_: string, names: unknown) => {
      renames.push(names);
      return true;
    };
    await expect(
      substituteParticipantFn(onCoach({ newcomer: { subject: "existing-user" } }), dependencies),
    ).rejects.toThrow(InvalidSubstitutionError);
    expect(renames).toEqual([]);

    const result = await substituteParticipantFn(
      onCoach({
        newcomer: { subject: "existing-user", givenName: "Петър", familyName: "Петров" },
      }),
      dependencies,
    );
    expect(renames).toEqual([
      { name: "Петър Иванов", givenName: "Петър", familyName: "Иванов" },
    ]);
    expect(result.boardedAt).toEqual(now);
  });

  test("a failed transaction keeps the Logto account and records the failure (F7)", async () => {
    const { dependencies, stores } = baseSetup();
    dependencies.unitOfWork.run = async () => {
      throw new Error("Simulated database constraint failure");
    };
    await expect(substituteParticipantFn(onCoach(), dependencies)).rejects.toThrow(
      "Simulated database constraint failure",
    );
    const auditEntries = await stores.auditLogs.getAll();
    expect(auditEntries.length).toBe(1);
    expect(auditEntries[0]).toMatchObject({
      eventId,
      registrationId: sourceRegId,
      status: 500,
    });
  });
});

describe("substituteParticipantFn at the Registry", () => {
  test("needs the whole registration", async () => {
    const { dependencies } = baseSetup();
    await expect(
      substituteParticipantFn(atRegistry({ completion: undefined }), dependencies),
    ).rejects.toThrow(InvalidSubstitutionError);
  });

  test("a new account gets the full profile; the newcomer arrives, also without a coach", async () => {
    const { dependencies, stores } = baseSetup({ onCoach: false });
    const created: { profile?: unknown }[] = [];
    const create = dependencies.participantDirectory.createUser;
    dependencies.participantDirectory.createUser = async (input: Parameters<typeof create>[0]) => {
      created.push(input as { profile?: unknown });
      return create(input);
    };

    const result = await substituteParticipantFn(atRegistry(), dependencies);

    expect(created[0]?.profile).toEqual({
      givenName: "Иван",
      familyName: "Иванов",
      middleName: "Петров",
      birthdate: "2010-05-15",
      gender: "male",
    });
    expect(result.arrivedAt).toEqual(now);
    expect(result.boardedAt).toBeNull();
    const replacement = await stores.registrations.get(result.replacementRegistrationId);
    expect(mainParticipation(replacement as never)).toMatchObject({
      categoryId,
      subcategoryId,
    });
    expect(replacement).toMatchObject({
      grade: 10,
      tshirtSize: "m",
      tshirtGender: "male",
      diet: "omnivore",
      parentName: "Георги Иванов",
      parentPhoneNumber: "0888222222",
    });
    const logistics = await dependencies.participantLogisticsRepository.findByRegistration(
      result.replacementRegistrationId,
    );
    expect(logistics?.arrivedAt).toEqual(now);
    expect(
      await dependencies.busAssignmentRepository.findByRegistration(
        result.replacementRegistrationId,
      ),
    ).toBeNull();
    const source = await stores.registrations.get(sourceRegId);
    expect(source?.cancellationReason).toContain(";bus:none|none;");
  });

  test("keeps the coach of the absent participant", async () => {
    const { dependencies } = baseSetup();
    const result = await substituteParticipantFn(atRegistry(), dependencies);
    expect(
      await dependencies.busAssignmentRepository.findByRegistration(
        result.replacementRegistrationId,
      ),
    ).toMatchObject({ busId, pinned: true });
  });

  test("a found account is given only the profile fields it lacks", async () => {
    const { dependencies } = baseSetup();
    dependencies.participantDirectory.findByIdFresh = async () =>
      profile({ birthdate: "2010-01-01", gender: "male" });
    const patches: unknown[] = [];
    dependencies.participantDirectory.patchById = async (_subject: string, fields: unknown) => {
      patches.push(fields);
      return true;
    };
    await substituteParticipantFn(
      atRegistry({ newcomer: { subject: "existing-user" } }),
      dependencies,
    );
    expect(patches).toEqual([{ middleName: "Петров" }]);
  });

  test("refuses a „само допълнителна“ category for the newcomer, and writes nothing", async () => {
    const { dependencies, stores } = baseSetup();
    await dependencies.categoryRepository.update(categoryId, {
      additionalOnly: true,
    } as never);

    await expect(
      substituteParticipantFn(atRegistry(), dependencies),
    ).rejects.toThrow(AdditionalOnlyCategoryError);

    expect((await stores.registrations.get(sourceRegId))?.status).toBe("confirmed");
    expect(stores.registrations.rows.size).toBe(1);
  });

  describe("labels", () => {
    const design = "77777777-7777-4777-8777-777777777771";
    const labels = [{ id: design, categoryId, name: "Дизайн", sortOrder: 0 }];

    test("the newcomer does not get the absent participant's label, only the one they pick", async () => {
      const { dependencies, stores } = baseSetup({ labels });
      await dependencies.participationRepository.updateMain(sourceRegId, {
        categoryLabelId: design,
      });
      const result = await substituteParticipantFn(
        atRegistry({ completion: { ...completion, categoryLabelId: design } }),
        dependencies,
      );
      const replacement = await stores.registrations.get(result.replacementRegistrationId);
      expect(mainParticipation(replacement as never).categoryLabelId).toBe(design);
    });

    test("on the coach the newcomer has no label until completion", async () => {
      const { dependencies, stores } = baseSetup({ labels });
      await dependencies.participationRepository.updateMain(sourceRegId, {
        categoryLabelId: design,
      });
      const result = await substituteParticipantFn(onCoach(), dependencies);
      const replacement = await stores.registrations.get(result.replacementRegistrationId);
      expect(mainParticipation(replacement as never)).toMatchObject({
        categoryId: null,
        categoryLabelId: null,
      });
    });

    test("at the Registry a category with labels needs one, and nothing is written without it", async () => {
      const { dependencies, stores } = baseSetup({ labels });
      await expect(
        substituteParticipantFn(atRegistry(), dependencies),
      ).rejects.toThrow(CategoryLabelRequiredError);
      expect((await stores.registrations.get(sourceRegId))?.status).toBe("confirmed");
      expect(stores.registrations.rows.size).toBe(1);
    });
  });

  test("checks age and the grade's subcategory", async () => {
    const { dependencies } = baseSetup();
    await expect(
      substituteParticipantFn(
        atRegistry({ completion: { ...completion, birthdate: "2006-10-14" } }),
        dependencies,
      ),
    ).rejects.toThrow(InvalidCompletionError);
    await expect(
      substituteParticipantFn(
        atRegistry({ completion: { ...completion, grade: 9 } }),
        dependencies,
      ),
    ).rejects.toThrow(InvalidCompletionError);
  });
});

describe("findSubstitutionNewcomerFn", () => {
  test("finds by an exact e-mail, phone, participant code or Logto ID", async () => {
    const { dependencies, stores } = baseSetup();
    await stores.participants.create({
      id: "existing-user",
      logtoSubject: "existing-user",
      code: "54321",
    });
    const asked: unknown[] = [];
    dependencies.participantDirectory.lookupByExactIdentifier = async (query: unknown) => {
      asked.push(query);
      return profile();
    };
    dependencies.participantDirectory.findById = async (subject: string) =>
      subject === "existing-user" ? profile() : null;

    for (const query of ["existing@example.com", "0888 777 777", "54321", "existing-user"]) {
      const result = await findSubstitutionNewcomerFn({ eventId, query }, dependencies);
      expect(result).toMatchObject({ found: true, subject: "existing-user", alreadyRegistered: false });
    }
    expect(asked).toEqual([{ email: "existing@example.com" }, { phone: "0888 777 777" }]);
    expect(
      await findSubstitutionNewcomerFn({ eventId, query: "12345" }, dependencies),
    ).toEqual({ found: false });
  });

  test("says when the account already holds a registration for the event", async () => {
    const { dependencies, stores } = baseSetup();
    dependencies.participantDirectory.findById = async () => profile();
    await stores.registrations.create(
      registration({ id: "other", eventId, logtoSubject: "existing-user" }),
    );
    expect(
      await findSubstitutionNewcomerFn({ eventId, query: "existing-user" }, dependencies),
    ).toMatchObject({ found: true, alreadyRegistered: true });
  });
});

describe("parseSubstitutionSnapshot", () => {
  test("cleanly parses normal snapshots and snapshots with boarded_override without corrupting groupName", () => {
    const refId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
    const testBusId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
    const testGroupId = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";

    // 1. Normal snapshot without boarded_override
    const normalReason = `Заменен от Иван Иванов (12345) [ref:${refId};bus:${testBusId}|${encodeURIComponent("Автобус 1")};group:${testGroupId}|${encodeURIComponent("МГ Русе - Русе")}]`;
    const normalParsed = parseSubstitutionSnapshot(normalReason);
    expect(normalParsed).not.toBeNull();
    expect(normalParsed?.valid).toBe(true);
    expect(normalParsed?.replacementRegistrationId).toBe(refId);
    expect(normalParsed?.bus).toEqual({ id: testBusId, name: "Автобус 1" });
    expect(normalParsed?.travelGroup).toEqual({ id: testGroupId, name: "МГ Русе - Русе" });
    expect(normalParsed?.boardedOverride).toBe(false);

    // 2. Snapshot with ;boarded_override:true
    const overrideReason = `Заменен от Иван Иванов (12345) [ref:${refId};bus:${testBusId}|${encodeURIComponent("Автобус 1")};group:${testGroupId}|${encodeURIComponent("МГ Русе - Русе")};boarded_override:true]`;
    const overrideParsed = parseSubstitutionSnapshot(overrideReason);
    expect(overrideParsed).not.toBeNull();
    expect(overrideParsed?.valid).toBe(true);
    expect(overrideParsed?.replacementRegistrationId).toBe(refId);
    expect(overrideParsed?.bus).toEqual({ id: testBusId, name: "Автобус 1" });
    expect(overrideParsed?.travelGroup).toEqual({ id: testGroupId, name: "МГ Русе - Русе" });
    expect(overrideParsed?.travelGroup?.name).toBe("МГ Русе - Русе");
    expect(overrideParsed?.travelGroup?.name).not.toContain("boarded_override");
    expect(overrideParsed?.boardedOverride).toBe(true);

    // 3. Snapshot with ;boarded_override:false
    const falseOverrideReason = `Заменен от Иван Иванов (12345) [ref:${refId};bus:${testBusId}|${encodeURIComponent("Автобус 1")};group:${testGroupId}|${encodeURIComponent("МГ Русе - Русе")};boarded_override:false]`;
    const falseOverrideParsed = parseSubstitutionSnapshot(falseOverrideReason);
    expect(falseOverrideParsed?.valid).toBe(true);
    expect(falseOverrideParsed?.travelGroup?.name).toBe("МГ Русе - Русе");
    expect(falseOverrideParsed?.boardedOverride).toBe(false);

    // 4. Snapshot with group:none| and ;boarded_override:true
    const noneGroupReason = `Заменен от Иван Иванов (12345) [ref:${refId};bus:${testBusId}|${encodeURIComponent("Автобус 1")};group:none|;boarded_override:true]`;
    const noneGroupParsed = parseSubstitutionSnapshot(noneGroupReason);
    expect(noneGroupParsed?.valid).toBe(true);
    expect(noneGroupParsed?.travelGroup).toBeNull();
    expect(noneGroupParsed?.boardedOverride).toBe(true);
  });

  test("a Registry substitution without a coach is a valid snapshot", () => {
    const refId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
    const parsed = parseSubstitutionSnapshot(
      `Заменен от Иван Иванов (12345) [ref:${refId};bus:none|none;group:none|none]`,
    );
    expect(parsed?.valid).toBe(true);
    expect(parsed?.bus).toBeNull();
  });
});
