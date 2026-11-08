import { noLabels } from "../support/category-labels";
import { describe, expect, test } from "bun:test";
import {
  cancelMyRegistrationFn,
  cancelRegistrationFn,
  RegistrationCancellationError,
} from "../../src/app/registration/cancelRegistrationFns";
import {
  updateRegistrationFn,
  CancelledRegistrationImmutableError,
} from "../../src/app/registration/updateRegistrationFn";
import { setRegistrationTurnedInFn } from "../../src/app/registration/turnInFns";
import { NotComingLockedError } from "../../src/app/accommodation/logisticsFns";
import {
  createRegistrationFn,
  RegistrationConflictError,
} from "../../src/app/registration/createRegistrationFn";
import {
  withMainParticipation,
} from "../support/participations";
import type {
  CategoryRepository,
  CriterionRepository,
  ScoreRepository,
  Event,
  EventRepository,
  ParticipantRepository,
  Registration,
  RegistrationForm,
  BusAssignmentRepository,
  RoomAssignmentRepository,
  RegistrationRepository,
  TransportOptionGroupRepository,
} from "../../src/core";

const mockEvent = (overrides: Partial<Event> = {}): Event =>
  ({
    id: "event-1",
    slug: "spring-2026",
    name: "Spring 2026",
    status: "open",
    registrationOpensAt: new Date("2026-09-01T00:00:00Z"),
    registrationClosesAt: new Date("2026-09-30T23:59:59Z"),
    startsAt: new Date("2026-10-15T00:00:00Z"),
    endsAt: new Date("2026-10-18T00:00:00Z"),
    eventTypeId: "type-1",
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  }) as Event;

const mockRegistration = (
  overrides: Partial<Registration> & { turnedInAt?: Date | null } = {},
): Registration =>
  withMainParticipation({
    id: "reg-1",
    code: "12345",
    logtoSubject: "user-1",
    eventId: "event-1",
    participationRole: "student",
    grade: 10,
    schoolId: null,
    region: null,
    settlement: null,
    diet: null,
    tshirtSize: null,
    tshirtGender: null,
    guardianType: null,
    parentName: null,
    parentPhoneNumber: null,
    guardianName: null,
    guardianPhoneNumber: null,
    guardianSubject: null,
    transportationType: null,
    transportationOptions: null,
    accommodationType: null,
    payment: null,
    status: "confirmed",
    cancellationReason: null,
    cancelledAt: null,
    cancelledBySubject: null,
    createdAt: new Date("2026-09-05T10:00:00Z"),
    updatedAt: new Date("2026-09-05T10:00:00Z"),
    ...overrides,
  }) as unknown as Registration;

describe("cancelMyRegistrationFn (participant self-service cancellation)", () => {
  test("successfully cancels registration within the open period", async () => {
    // `as` keeps TS from narrowing this to `null`: it is assigned inside a callback.
    let updatedPayload = null as Partial<Registration> | null;
    const reg = mockRegistration();
    const event = mockEvent();
    const fixedNow = new Date("2026-09-10T12:00:00Z");

    const result = await cancelMyRegistrationFn(
      {
        subject: "user-1",
        eventId: "event-1",
        reason: "Cannot attend due to exams",
        now: fixedNow,
      },
      {
        registrationRepository: {
          findBySubjectAndEvent: async () => reg,
          update: async (_id: string, data: Partial<Registration>) => {
            updatedPayload = data;
            return { ...reg, ...data } as Registration;
          },
        } as unknown as RegistrationRepository,
        eventRepository: {
          get: async () => event,
        } as unknown as EventRepository,
      },
    );

    expect(result).not.toBeNull();
    expect(result?.status).toBe("cancelled_by_participant");
    expect(updatedPayload).toEqual({
      status: "cancelled_by_participant",
      cancellationReason: "Cannot attend due to exams",
      cancelledAt: fixedNow,
      cancelledBySubject: "user-1",
    });
  });

  test("returns null when no active registration exists for the user", async () => {
    const result = await cancelMyRegistrationFn(
      {
        subject: "unknown-user",
        eventId: "event-1",
        reason: "Changed my mind",
      },
      {
        registrationRepository: {
          findBySubjectAndEvent: async () => null,
        } as unknown as RegistrationRepository,
        eventRepository: {
          get: async () => mockEvent(),
        } as unknown as EventRepository,
      },
    );

    expect(result).toBeNull();
  });

  test("rejects cancellation when the event is not in 'open' status", async () => {
    await expect(
      cancelMyRegistrationFn(
        {
          subject: "user-1",
          eventId: "event-1",
          reason: "Trying to cancel closed event",
        },
        {
          registrationRepository: {
            findBySubjectAndEvent: async () => mockRegistration(),
          } as unknown as RegistrationRepository,
          eventRepository: {
            get: async () => mockEvent({ status: "closed" }),
          } as unknown as EventRepository,
        },
      ),
    ).rejects.toBeInstanceOf(RegistrationCancellationError);
  });

  test("rejects cancellation before registration period has opened", async () => {
    const beforeOpen = new Date("2026-08-30T00:00:00Z");

    await expect(
      cancelMyRegistrationFn(
        {
          subject: "user-1",
          eventId: "event-1",
          reason: "Too early",
          now: beforeOpen,
        },
        {
          registrationRepository: {
            findBySubjectAndEvent: async () => mockRegistration(),
          } as unknown as RegistrationRepository,
          eventRepository: {
            get: async () => mockEvent(),
          } as unknown as EventRepository,
        },
      ),
    ).rejects.toBeInstanceOf(RegistrationCancellationError);
  });

  test("rejects cancellation after registration period has closed", async () => {
    const afterClose = new Date("2026-10-01T00:00:00Z");

    await expect(
      cancelMyRegistrationFn(
        {
          subject: "user-1",
          eventId: "event-1",
          reason: "Too late",
          now: afterClose,
        },
        {
          registrationRepository: {
            findBySubjectAndEvent: async () => mockRegistration(),
          } as unknown as RegistrationRepository,
          eventRepository: {
            get: async () => mockEvent(),
          } as unknown as EventRepository,
        },
      ),
    ).rejects.toBeInstanceOf(RegistrationCancellationError);
  });
});

describe("cancelRegistrationFn (administrator cancellation)", () => {
  test("successfully cancels registration with actor, timestamp and optional reason", async () => {
    // `as` keeps TS from narrowing this to `null`: it is assigned inside a callback.
    let updatedPayload = null as Partial<Registration> | null;
    const reg = mockRegistration();
    const fixedNow = new Date("2026-09-12T15:30:00Z");

    const result = await cancelRegistrationFn(
      {
        id: "reg-1",
        actorSubject: "admin-subject-123",
        reason: "Disqualified per rule 4",
        now: fixedNow,
      },
      {
        registrationRepository: {
          get: async () => reg,
          update: async (_id: string, data: Partial<Registration>) => {
            updatedPayload = data;
            return { ...reg, ...data } as Registration;
          },
        } as unknown as RegistrationRepository,
      },
    );

    expect(result).not.toBeNull();
    expect(result?.status).toBe("cancelled_by_admin");
    expect(updatedPayload).toEqual({
      status: "cancelled_by_admin",
      cancellationReason: "Disqualified per rule 4",
      cancelledAt: fixedNow,
      cancelledBySubject: "admin-subject-123",
    });
  });

  test("allows admin cancellation without providing a reason", async () => {
    // `as` keeps TS from narrowing this to `null`: it is assigned inside a callback.
    let updatedPayload = null as Partial<Registration> | null;
    const reg = mockRegistration();
    const fixedNow = new Date("2026-09-12T15:30:00Z");

    const result = await cancelRegistrationFn(
      {
        id: "reg-1",
        actorSubject: "admin-subject-123",
        now: fixedNow,
      },
      {
        registrationRepository: {
          get: async () => reg,
          update: async (_id: string, data: Partial<Registration>) => {
            updatedPayload = data;
            return { ...reg, ...data } as Registration;
          },
        } as unknown as RegistrationRepository,
      },
    );

    expect(result?.cancellationReason).toBeNull();
    expect(updatedPayload?.cancellationReason).toBeNull();
  });

  test("returns null when registration is not found", async () => {
    const result = await cancelRegistrationFn(
      {
        id: "non-existent-id",
        actorSubject: "admin-1",
      },
      {
        registrationRepository: {
          get: async () => null,
        } as unknown as RegistrationRepository,
      },
    );

    expect(result).toBeNull();
  });

  test("rejects cancelling a registration that was already cancelled by participant", async () => {
    const alreadyCancelled = mockRegistration({
      status: "cancelled_by_participant",
      cancelledAt: new Date(),
    });

    await expect(
      cancelRegistrationFn(
        {
          id: "reg-1",
          actorSubject: "admin-1",
        },
        {
          registrationRepository: {
            get: async () => alreadyCancelled,
          } as unknown as RegistrationRepository,
        },
      ),
    ).rejects.toBeInstanceOf(RegistrationCancellationError);
  });

  test("rejects cancelling a registration that was already cancelled by admin", async () => {
    const alreadyCancelled = mockRegistration({
      status: "cancelled_by_admin",
      cancelledAt: new Date(),
    });

    await expect(
      cancelRegistrationFn(
        {
          id: "reg-1",
          actorSubject: "admin-1",
        },
        {
          registrationRepository: {
            get: async () => alreadyCancelled,
          } as unknown as RegistrationRepository,
        },
      ),
    ).rejects.toBeInstanceOf(RegistrationCancellationError);
  });
});

describe("registration staff edits", () => {
  const turnInDependencies = (
    registration: Registration,
    updates: Record<string, unknown>[],
    logistics: unknown = null,
  ) => ({
    registrationRepository: {
      get: async () => registration,
      listByEvent: async () => [registration],
    },
    participationRepository: {
      update: async (_id: string, input: Record<string, unknown>) => {
        updates.push(input);
        return null;
      },
    },
    criterionRepository: { listByEventCategory: async () => [] },
    participantLogisticsRepository: {
      findByRegistration: async () => logistics as never,
    },
    categoryRepository: { get: async () => null },
    categoryLabelRepository: noLabels,
    scoreRepository: { listByRegistrationIds: async () => [] },
  });

  test("records the server time when work is marked as turned in", async () => {
    const registration = mockRegistration({ turnedInAt: null });
    const updates: Record<string, unknown>[] = [];
    const before = Date.now();

    await setRegistrationTurnedInFn(
      "reg-1",
      true,
      turnInDependencies(registration, updates),
      "staff-1",
    );

    const update = updates[0];
    expect(update?.turnedInAt).toBeInstanceOf(Date);
    expect((update?.turnedInAt as Date).getTime()).toBeGreaterThanOrEqual(
      before,
    );
    expect((update?.turnedInAt as Date).getTime()).toBeLessThanOrEqual(
      Date.now(),
    );
    expect(update).not.toHaveProperty("turnedIn");
  });

  test("clears the timestamp when work is marked as not turned in", async () => {
    const registration = mockRegistration({ turnedInAt: new Date() });
    const updates: Record<string, unknown>[] = [];

    await setRegistrationTurnedInFn(
      "reg-1",
      false,
      turnInDependencies(registration, updates),
      "staff-1",
    );

    expect(updates[0]?.turnedInAt).toBeNull();
    expect(updates[0]).not.toHaveProperty("turnedIn");
  });

  test("refuses to set or clear turn-in for someone marked „Няма да дойде“", async () => {
    const registration = mockRegistration({ turnedInAt: null });
    const updates: Record<string, unknown>[] = [];
    for (const turnedIn of [true, false]) {
      await expect(
        setRegistrationTurnedInFn(
          "reg-1",
          turnedIn,
          turnInDependencies(registration, updates, { willAttend: false }),
          "staff-1",
        ),
      ).rejects.toBeInstanceOf(NotComingLockedError);
    }
    expect(updates).toHaveLength(0);
  });

  test("throws CancelledRegistrationImmutableError when trying to edit participant-cancelled registration", async () => {
    const cancelled = mockRegistration({ status: "cancelled_by_participant" });

    await expect(
      updateRegistrationFn(
        { id: "reg-1", input: { diet: "vegetarian" } },
        {
          busAssignmentRepository: {} as unknown as BusAssignmentRepository,
          roomAssignmentRepository: {} as unknown as RoomAssignmentRepository,
          participationRepository: { updateMain: async () => null, delete: async () => {} },
          categoryRepository: {} as unknown as CategoryRepository,
          categoryLabelRepository: noLabels,
          criterionRepository: {} as unknown as CriterionRepository,
          scoreRepository: {} as unknown as ScoreRepository,
          registrationRepository: {
            get: async () => cancelled,
          } as unknown as RegistrationRepository,
          transportOptionGroupRepository: {
            listByEvent: async () => [],
          } as unknown as TransportOptionGroupRepository,
        },
      ),
    ).rejects.toBeInstanceOf(CancelledRegistrationImmutableError);
  });

  test("throws CancelledRegistrationImmutableError when trying to edit admin-cancelled registration", async () => {
    const cancelled = mockRegistration({ status: "cancelled_by_admin" });

    await expect(
      updateRegistrationFn(
        { id: "reg-1", input: { diet: "vegetarian" } },
        {
          busAssignmentRepository: {} as unknown as BusAssignmentRepository,
          roomAssignmentRepository: {} as unknown as RoomAssignmentRepository,
          participationRepository: { updateMain: async () => null, delete: async () => {} },
          categoryRepository: {} as unknown as CategoryRepository,
          categoryLabelRepository: noLabels,
          criterionRepository: {} as unknown as CriterionRepository,
          scoreRepository: {} as unknown as ScoreRepository,
          registrationRepository: {
            get: async () => cancelled,
          } as unknown as RegistrationRepository,
          transportOptionGroupRepository: {
            listByEvent: async () => [],
          } as unknown as TransportOptionGroupRepository,
        },
      ),
    ).rejects.toBeInstanceOf(CancelledRegistrationImmutableError);
  });
});

describe("createRegistrationFn — re-registration policies", () => {
  test("blocks re-registration when previously cancelled by an administrator", async () => {
    const adminCancelled = mockRegistration({
      status: "cancelled_by_admin",
    });

    const deps = {
      eventRepository: {
        get: async () => mockEvent(),
      } as unknown as EventRepository,
      registrationRepository: {
        findBySubjectAndEvent: async () => null,
        findAdminCancelledBySubjectAndEvent: async () => adminCancelled,
      } as unknown as RegistrationRepository,
      categoryRepository: {
      get: async () => null,
    } as unknown as CategoryRepository,
      categoryLabelRepository: noLabels,
    participantRepository: {
        ensureCode: async () => "12345",
      } as unknown as ParticipantRepository,
      transportOptionGroupRepository: {
        listByEvent: async () => [],
      } as unknown as TransportOptionGroupRepository,
    };

    await expect(
      createRegistrationFn(
        {
          subject: "user-1",
          eventId: "event-1",
          form: { participationRole: "student" } as RegistrationForm,
          now: new Date("2026-09-10T12:00:00Z"),
        },
        deps,
      ),
    ).rejects.toThrow(RegistrationConflictError);
  });

  test("allows re-registration when previously cancelled by participant", async () => {
    let createdRecord: Record<string, unknown> | null = null;

    const deps = {
      eventRepository: {
        get: async () => mockEvent(),
      } as unknown as EventRepository,
      registrationRepository: {
        // Active registration returns null (since cancelled_by_participant is not active)
        findBySubjectAndEvent: async () => null,
        // Admin cancelled returns null
        findAdminCancelledBySubjectAndEvent: async () => null,
        create: async (data: Record<string, unknown>) => {
          createdRecord = data;
          return { id: "new-reg-id", ...data } as unknown as Registration;
        },
      } as unknown as RegistrationRepository,
      categoryRepository: {
      get: async () => null,
    } as unknown as CategoryRepository,
      categoryLabelRepository: noLabels,
    participantRepository: {
        ensureCode: async () => "12345",
      } as unknown as ParticipantRepository,
      transportOptionGroupRepository: {
        listByEvent: async () => [],
      } as unknown as TransportOptionGroupRepository,
    };

    const result = await createRegistrationFn(
      {
        subject: "user-1",
        eventId: "event-1",
        form: { participationRole: "student" } as RegistrationForm,
        now: new Date("2026-09-10T12:00:00Z"),
      },
      deps,
    );

    expect(result).not.toBeNull();
    expect(createdRecord).not.toBeNull();
    expect((result as Registration).code).toBe("12345");
  });
});
