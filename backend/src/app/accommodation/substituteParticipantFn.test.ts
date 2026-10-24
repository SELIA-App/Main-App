import { describe, expect, test } from "bun:test";
import { makeAccommodationDeps, registration } from "../../../tests/accommodation/fakes";
import {
  CoachMismatchError,
  SourceAlreadyBoardedError,
  substituteParticipantFn,
} from "./substituteParticipantFn";
import { CancelledOperationalRegistrationError } from "./logisticsFns";
import { RegistrationConflictError } from "../registration/createRegistrationFn";
import {
  InvalidSubstitutionError,
  parseSubstitutionSnapshot,
  type ParticipantProfile,
} from "../../core";

const eventId = "11111111-1111-4111-8111-111111111111";
const categoryId = "22222222-2222-4222-8222-222222222222";
const subcategoryId = "33333333-3333-4333-8333-333333333333";
const busId = "44444444-4444-4444-8444-444444444444";
const otherBusId = "55555555-5555-4555-8555-555555555555";
const sourceRegId = "66666666-6666-4666-8666-666666666666";

function baseSetup() {
  const source = registration({
    id: sourceRegId,
    eventId,
    participationRole: "student",
    status: "confirmed",
    grade: 10,
    guardianType: "teacher",
    tshirtGender: "male",
    logtoSubject: "source-user",
  });

  const { stores, dependencies } = makeAccommodationDeps({
    registrations: [source],
    buses: [
      { id: busId, eventId, name: "Автобус 1" },
      { id: otherBusId, eventId, name: "Автобус 2" },
    ],
    busAssignments: [
      { id: "ba-1", eventId, registrationId: sourceRegId, busId, source: "manual", pinned: false },
    ],
    categories: [{ id: categoryId, eventId, name: "Информатика", slug: "inf" }],
    subcategories: [
      { id: subcategoryId, categoryId, name: "10 клас", minGrade: 10, maxGrade: 10 },
    ],
  });

  return { stores, dependencies, source };
}

const defaultProfile = {
  givenName: "Иван",
  middleName: "Петров",
  familyName: "Иванов",
  birthdate: "2010-05-15",
  gender: "male" as const,
};

describe("substituteParticipantFn", () => {
  test("never-onboarded replacement provisions in local DB and claims global code (R1)", async () => {
    const { dependencies, stores } = baseSetup();

    const result = await substituteParticipantFn(
      {
        eventId,
        sourceRegistrationId: sourceRegId,
        actorSubject: "staff-1",
        expectedBusId: busId,
        identifier: { email: "new@example.com", phone: "0888123456" },
        profile: defaultProfile,
        categoryId,
        grade: 10,
      },
      dependencies,
    );

    expect(result.replacementRegistrationId).toBeDefined();
    expect(result.participantCode).toBeDefined();

    // Verify replacement participant exists in participants table
    const participants = await stores.participants.getAll();
    expect(participants.length).toBe(1);
    expect(participants[0]?.code).toBe(result.participantCode);

    // Verify replacement registration
    const replacement = await stores.registrations.get(result.replacementRegistrationId);
    expect(replacement).toMatchObject({
      code: result.participantCode,
      status: "confirmed",
      participantGroupId: null,
      parentName: null,
      parentPhoneNumber: null,
    });

    // Verify source registration cancelled with substitution metadata
    const source = await stores.registrations.get(sourceRegId);
    expect(source?.status).toBe("cancelled_by_admin");
    expect(source?.cancellationReason).toContain(`[ref:${result.replacementRegistrationId};bus:${busId}|`);

    // Verify coach assignment
    const busAssignment = await dependencies.busAssignmentRepository.findByRegistration(
      result.replacementRegistrationId,
    );
    expect(busAssignment).toMatchObject({
      busId,
      source: "manual",
      pinned: true,
    });
  });

  test("already-onboarded replacement reuses existing global code (R1)", async () => {
    const { dependencies, stores } = baseSetup();

    // Pre-provision participant with an existing code
    await stores.participants.create({
      id: "existing-user",
      logtoSubject: "existing-user",
      code: "77777",
    });

    dependencies.participantDirectory.lookupByExactIdentifier = async () =>
      ({
        id: "existing-user",
        email: "existing@example.com",
        phone: "359888777777",
        name: "Иван Иванов",
        givenName: "Иван",
        middleName: "Петров",
        familyName: "Иванов",
        birthdate: "2010-05-15",
        gender: "male",
        username: null,
        githubUsername: null,
        discordId: null,
        avatar: null,
        customData: {},
      }) as ParticipantProfile;

    const result = await substituteParticipantFn(
      {
        eventId,
        sourceRegistrationId: sourceRegId,
        actorSubject: "staff-1",
        expectedBusId: busId,
        identifier: { email: "existing@example.com" },
        profile: defaultProfile,
        categoryId,
        grade: 10,
      },
      dependencies,
    );

    expect(result.participantCode).toBe("77777");
    const replacement = await stores.registrations.get(result.replacementRegistrationId);
    expect(replacement?.code).toBe("77777");
  });

  test("operator expected coach mismatch rejects with 409 (R6)", async () => {
    const { dependencies } = baseSetup();

    await expect(
      substituteParticipantFn(
        {
          eventId,
          sourceRegistrationId: sourceRegId,
          actorSubject: "staff-1",
          expectedBusId: otherBusId, // Operator expects otherBusId, but source is on busId
          identifier: { email: "new@example.com", phone: "0888123456" },
          profile: defaultProfile,
          categoryId,
          grade: 10,
        },
        dependencies,
      ),
    ).rejects.toBeInstanceOf(CoachMismatchError);
  });

  test("concurrently changed source guardian mode (teacher to standalone) gracefully adapts under-18 replacement to teacher", async () => {
    const { dependencies, stores } = baseSetup();

    // In unitOfWork.run, simulate concurrent update to standalone
    const originalRun = dependencies.unitOfWork.run;
    dependencies.unitOfWork.run = async (work: any, options?: any) => {
      await stores.registrations.update(sourceRegId, {
        guardianType: "standalone",
      });
      return originalRun(work, options);
    };

    // Under-18 birthdate (16 years old in 2026)
    const result = await substituteParticipantFn(
      {
        eventId,
        sourceRegistrationId: sourceRegId,
        actorSubject: "staff-1",
        expectedBusId: busId,
        identifier: { email: "young@example.com", phone: "0888123456" },
        profile: {
          ...defaultProfile,
          birthdate: "2010-05-15",
        },
        categoryId,
        grade: 10,
        now: new Date("2026-10-14"),
      },
      dependencies,
    );
    expect(result.replacementRegistrationId).toBeDefined();
    const replacement = await stores.registrations.get(
      result.replacementRegistrationId,
    );
    expect(replacement?.guardianType).toBe("teacher");
  });

  test("replacement previously cancelled by administrator is rejected with 409 during preflight and commit (F3)", async () => {
    const { dependencies, stores } = baseSetup();

    // Existing admin-cancelled registration for replacement user
    await stores.registrations.create({
      id: "cancelled-reg",
      eventId,
      logtoSubject: "cancelled-user",
      status: "cancelled_by_admin",
      cancellationReason: "Admin cancelled",
    });

    dependencies.participantDirectory.lookupByExactIdentifier = async () =>
      ({
        id: "cancelled-user",
        email: "cancelled@example.com",
        phone: "359888999999",
        name: "Петър Иванов",
        givenName: "Петър",
        middleName: "Иванов",
        familyName: "Иванов",
        birthdate: "2010-05-15",
        gender: "male",
        username: null,
        githubUsername: null,
        discordId: null,
        avatar: null,
        customData: {},
      }) as ParticipantProfile;

    await expect(
      substituteParticipantFn(
        {
          eventId,
          sourceRegistrationId: sourceRegId,
          actorSubject: "staff-1",
          expectedBusId: busId,
          identifier: { email: "cancelled@example.com" },
          profile: defaultProfile,
          categoryId,
          grade: 10,
        },
        dependencies,
      ),
    ).rejects.toBeInstanceOf(RegistrationConflictError);
  });

  test("adopted conflict-recovered account profile completed and validated (F2)", async () => {
    const { dependencies, stores } = baseSetup();

    let patchCalled = false;
    dependencies.participantDirectory.patchById = async () => {
      patchCalled = true;
      return true;
    };

    dependencies.participantDirectory.createUser = async () => {
      // Simulate 422 recovery returning existing incomplete account
      return {
        profile: {
          id: "recovered-user",
          email: "rec@example.com",
          phone: "359888111222",
          name: "Иван Иванов",
          givenName: "Иван",
          middleName: "Петров",
          familyName: "Иванов",
          birthdate: "2010-05-15",
          gender: "male",
          username: null,
          githubUsername: null,
          discordId: null,
          avatar: null,
          customData: {},
        },
        created: false, // conflict-recovered
      };
    };

    const result = await substituteParticipantFn(
      {
        eventId,
        sourceRegistrationId: sourceRegId,
        actorSubject: "staff-1",
        expectedBusId: busId,
        identifier: { email: "rec@example.com", phone: "0888111222" },
        profile: defaultProfile,
        categoryId,
        grade: 10,
      },
      dependencies,
    );

    expect(patchCalled).toBe(true);
    expect(result.replacementRegistrationId).toBeDefined();

    const replacement = await stores.registrations.get(result.replacementRegistrationId);
    expect(replacement?.logtoSubject).toBe("recovered-user");
  });

  test("preflight rejection performs zero Logto writes and zero DB writes", async () => {
    const { dependencies, stores } = baseSetup();

    let logtoWrites = 0;
    dependencies.participantDirectory.createUser = async () => {
      logtoWrites++;
      throw new Error("Should not be called");
    };
    dependencies.participantDirectory.patchById = async () => {
      logtoWrites++;
      return true;
    };

    const initialRegCount = (await stores.registrations.getAll()).length;

    // Reject due to invalid age >= 20
    await expect(
      substituteParticipantFn(
        {
          eventId,
          sourceRegistrationId: sourceRegId,
          actorSubject: "staff-1",
          expectedBusId: busId,
          identifier: { email: "old@example.com", phone: "0888123456" },
          profile: {
            ...defaultProfile,
            birthdate: "2000-01-01",
          },
          categoryId,
          grade: 10,
          now: new Date("2026-10-14"),
        },
        dependencies,
      ),
    ).rejects.toBeInstanceOf(InvalidSubstitutionError);

    expect(logtoWrites).toBe(0);
    expect((await stores.registrations.getAll()).length).toBe(initialRegCount);
  });

  test("source registration race condition rejection (409)", async () => {
    const { dependencies, stores } = baseSetup();

    // Concurrently cancel source before substitution transaction
    await stores.registrations.update(sourceRegId, {
      status: "cancelled_by_admin",
      cancellationReason: "Cancelled earlier",
    });

    await expect(
      substituteParticipantFn(
        {
          eventId,
          sourceRegistrationId: sourceRegId,
          actorSubject: "staff-1",
          expectedBusId: busId,
          identifier: { email: "new@example.com", phone: "0888123456" },
          profile: defaultProfile,
          categoryId,
          grade: 10,
        },
        dependencies,
      ),
    ).rejects.toBeInstanceOf(CancelledOperationalRegistrationError);
  });

  test("permanent DB abort retains Logto user and records failure in audit repository outside transaction (F7)", async () => {
    const { dependencies, stores } = baseSetup();

    let createdUserRetained = false;
    dependencies.participantDirectory.createUser = async () => {
      createdUserRetained = true;
      return {
        profile: {
          id: "retained-user",
          email: "fail@example.com",
          phone: "359888999000",
          name: "Иван Иванов",
          givenName: "Иван",
          middleName: "Петров",
          familyName: "Иванов",
          birthdate: "2010-05-15",
          gender: "male",
          username: null,
          githubUsername: null,
          discordId: null,
          avatar: null,
          customData: {},
        },
        created: true,
      };
    };

    // Inject a failure inside the database transaction
    dependencies.unitOfWork.run = async () => {
      throw new Error("Simulated database constraint failure");
    };

    await expect(
      substituteParticipantFn(
        {
          eventId,
          sourceRegistrationId: sourceRegId,
          actorSubject: "staff-1",
          expectedBusId: busId,
          identifier: { email: "fail@example.com", phone: "0888999000" },
          profile: defaultProfile,
          categoryId,
          grade: 10,
        },
        dependencies,
      ),
    ).rejects.toThrow("Simulated database constraint failure");

    // Assert Logto user was retained (not deleted)
    expect(createdUserRetained).toBe(true);

    // Assert audit log entry recorded failure outside transaction
    const auditEntries = await stores.auditLogs.getAll();
    expect(auditEntries.length).toBe(1);
    expect(auditEntries[0]).toMatchObject({
      eventId,
      registrationId: sourceRegId,
      status: 500,
    });
    expect((auditEntries[0]?.body as Record<string, unknown>).failureReason).toBe(
      "Simulated database constraint failure",
    );
  });

  test("pinned coach assignment retained and source room assignment kept without auto-transfer", async () => {
    const { dependencies, stores } = baseSetup();

    // Assign source to a room in hotel-1
    await stores.eventHotels.create({ id: "eh-1", eventId, hotelId: "h-1" });
    await stores.rooms.create({ id: "room-1", eventHotelId: "eh-1" });
    await stores.roomAssignments.create({
      id: "ra-source",
      registrationId: sourceRegId,
      roomId: "room-1",
    });

    const result = await substituteParticipantFn(
      {
        eventId,
        sourceRegistrationId: sourceRegId,
        actorSubject: "staff-1",
        expectedBusId: busId,
        identifier: { email: "new@example.com", phone: "0888123456" },
        profile: {
          ...defaultProfile,
          gender: "male",
        },
        categoryId,
        grade: 10,
      },
      dependencies,
    );

    expect(result.affectedEventHotelIds).toEqual(["eh-1"]);

    // Verify replacement room is NOT automatically assigned (remains unassigned in hotel board)
    const replacementRoomAssignment =
      await dependencies.roomAssignmentRepository.findByRegistration(
        result.replacementRegistrationId,
      );
    expect(replacementRoomAssignment).toBeNull();

    // Verify source room assignment is kept
    const sourceRoomAssignment =
      await dependencies.roomAssignmentRepository.findByRegistration(sourceRegId);
    expect(sourceRoomAssignment?.roomId).toBe("room-1");

    // Verify bus assignment is pinned
    const busAssignment =
      await dependencies.busAssignmentRepository.findByRegistration(
        result.replacementRegistrationId,
      );
    expect(busAssignment?.pinned).toBe(true);
    expect(busAssignment?.source).toBe("manual");
  });

  test("concurrent conflict-recovered account already enrolled in event is rejected with 409", async () => {
    const { dependencies, stores } = baseSetup();

    // The recovered user already has a registration in the same event
    await stores.registrations.create(
      registration({
        id: "conflict-existing-reg",
        eventId,
        logtoSubject: "conflict-subject",
        status: "confirmed",
      }),
    );

    // Simulate 422 conflict recovery returning this user
    dependencies.participantDirectory.createUser = async () => ({
      profile: {
        id: "conflict-subject",
        email: "conflict@example.com",
        phone: "359888999999",
        name: "Иван Иванов",
        givenName: "Иван",
        middleName: "Петров",
        familyName: "Иванов",
        birthdate: "2010-05-15",
        gender: "male",
        username: null,
        githubUsername: null,
        discordId: null,
        avatar: null,
        customData: {},
      },
      created: false,
    });

    await expect(
      substituteParticipantFn(
        {
          eventId,
          sourceRegistrationId: sourceRegId,
          actorSubject: "staff-1",
          expectedBusId: busId,
          identifier: { email: "conflict@example.com", phone: "0888999999" },
          profile: defaultProfile,
          categoryId,
          grade: 10,
        },
        dependencies,
      ),
    ).rejects.toBeInstanceOf(RegistrationConflictError);
  });

  test("substitution succeeds when public registration is closed", async () => {
    const { dependencies, stores } = baseSetup();

    // Substitute participant even if current date is long past any registration deadline
    const pastDeadlineDate = new Date("2026-12-31T23:59:59Z");

    const result = await substituteParticipantFn(
      {
        eventId,
        sourceRegistrationId: sourceRegId,
        actorSubject: "staff-1",
        expectedBusId: busId,
        identifier: { email: "closed-test@example.com", phone: "0888000111" },
        profile: {
          ...defaultProfile,
          birthdate: "2010-05-15",
        },
        categoryId,
        grade: 10,
        now: pastDeadlineDate,
      },
      dependencies,
    );

    expect(result.replacementRegistrationId).toBeDefined();
    const rep = await stores.registrations.get(result.replacementRegistrationId);
    expect(rep).not.toBeNull();
  });

  test("already-boarded source rejected without confirmBoarded flag", async () => {
    const { dependencies } = baseSetup();

    // Mark source as boarded
    await dependencies.participantLogisticsRepository.upsertState({
      eventId,
      registrationId: sourceRegId,
      boardedAt: new Date("2026-09-01T08:00:00Z"),
      willAttend: true,
    });

    await expect(
      substituteParticipantFn(
        {
          eventId,
          sourceRegistrationId: sourceRegId,
          actorSubject: "staff-1",
          expectedBusId: busId,
          identifier: { email: "boarded-test@example.com", phone: "0888111222" },
          profile: {
            ...defaultProfile,
            birthdate: "2010-05-15",
          },
          categoryId,
          grade: 10,
        },
        dependencies,
      ),
    ).rejects.toBeInstanceOf(SourceAlreadyBoardedError);
  });

  test("already-boarded source succeeds when confirmBoarded is true", async () => {
    const { dependencies, stores } = baseSetup();

    // Mark source as boarded
    await dependencies.participantLogisticsRepository.upsertState({
      eventId,
      registrationId: sourceRegId,
      boardedAt: new Date("2026-09-01T08:00:00Z"),
      willAttend: true,
    });

    const result = await substituteParticipantFn(
      {
        eventId,
        sourceRegistrationId: sourceRegId,
        actorSubject: "staff-1",
        expectedBusId: busId,
        identifier: { email: "boarded-confirmed@example.com", phone: "0888111333" },
        profile: {
          ...defaultProfile,
          birthdate: "2010-05-15",
        },
        categoryId,
        grade: 10,
        confirmBoarded: true,
      },
      dependencies,
    );

    expect(result.replacementRegistrationId).toBeDefined();
    // Replacement is boarded
    expect(result.boardedAt).toBeDefined();

    // Source is cancelled with override in reason
    const sourceReg = await stores.registrations.get(sourceRegId);
    expect(sourceReg?.status).toBe("cancelled_by_admin");
    expect(sourceReg?.cancellationReason).toContain("boarded_override:true");
    const parsedSnapshot = parseSubstitutionSnapshot(
      (sourceReg?.cancellationReason as string | null) ?? null,
    );
    expect(parsedSnapshot?.boardedOverride).toBe(true);

    // Source logistics has cleared boardedAt
    const sourceLogistics = await dependencies.participantLogisticsRepository.findByRegistration(sourceRegId);
    expect(sourceLogistics?.boardedAt).toBeNull();
    expect(sourceLogistics?.willAttend).toBe(false);
  });

  test("parseSubstitutionSnapshot cleanly parses normal snapshots and snapshots with boarded_override without corrupting groupName", () => {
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
});

