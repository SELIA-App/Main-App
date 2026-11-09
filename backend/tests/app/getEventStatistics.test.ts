import { mainParticipationOf, withMainParticipation } from "../support/participations";
import { describe, expect, test } from "bun:test";
import {
  EventStatisticsNotFoundError,
  getEventStatisticsFn,
} from "../../src/app/registration/getEventStatisticsFn";
import type {
  Category,
  CategoryRepository,
  Event,
  EventRepository,
  ParticipantDirectory,
  ParticipantProfile,
  ParticipationRole,
  Registration,
  RegistrationRepository,
  Subcategory,
  SubcategoryRepository,
} from "../../src/core";

const EVENT_ID = "11111111-1111-4111-8111-111111111111";

const event = (overrides: Partial<Event> = {}): Event =>
  ({
    id: EVENT_ID,
    name: "Състезание",
    slug: "sastezanie",
    eventTypeId: "type-1",
    status: "open",
    startsAt: null,
    endsAt: null,
    registrationOpensAt: null,
    registrationClosesAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  }) as Event;

const category = (
  id: string,
  name: string,
  owner = EVENT_ID,
  extra: Partial<Category> = {},
): Category =>
  ({
    ...extra,
    id,
    eventId: owner,
    eventTypeId: owner ? null : "type-1",
    name,
    slug: name.toLocaleLowerCase(),
    createdAt: new Date(),
    updatedAt: new Date(),
  }) as Category;

const gradeGroup = (
  id: string,
  categoryId: string,
  name: string,
): Subcategory =>
  ({
    id,
    categoryId,
    name,
    minGrade: null,
    maxGrade: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  }) as Subcategory;

function registration(
  id: string,
  participationRole: ParticipationRole,
  overrides: Partial<Registration> & {
    categoryId?: string | null;
    subcategoryId?: string | null;
  } = {},
): Registration {
  return withMainParticipation({
    id,
    code: `code-${id}`,
    logtoSubject: `subject-${id}`,
    eventId: EVENT_ID,
    participationRole,
    grade: null,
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
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  }) as unknown as Registration;
}

function profile(
  id: string,
  givenName: string,
  familyName: string,
  middleName: string | null = null,
): ParticipantProfile {
  return {
    id,
    username: null,
    email: `${id}@example.com`,
    phone: "+359000000000",
    name: `${givenName} ${familyName}`,
    givenName,
    middleName,
    familyName,
    birthdate: null,
    gender: null,
    githubUsername: null,
    discordId: null,
    avatar: null,
    customData: { private: true },
  };
}

interface FixtureOptions {
  selectedEvent?: Event | null;
  registrations?: Registration[];
  eventCategories?: Category[];
  typeCategories?: Category[];
  gradeGroups?: Record<string, Subcategory[]>;
  profiles?: Record<string, ParticipantProfile | null>;
  directoryError?: Error;
}

function fixture(options: FixtureOptions = {}) {
  let typeCategoryCalls = 0;
  const registrationEventIds: string[] = [];
  const selectedEvent =
    options.selectedEvent === undefined ? event() : options.selectedEvent;
  const eventCategories = options.eventCategories ?? [];
  const typeCategories = options.typeCategories ?? [];
  const profiles = options.profiles ?? {};

  const dependencies = {
    eventRepository: {
      get: async (id: string) =>
        selectedEvent && id === selectedEvent.id ? selectedEvent : null,
      findBySlug: async (slug: string) =>
        selectedEvent && slug === selectedEvent.slug ? selectedEvent : null,
    } as unknown as EventRepository,
    registrationRepository: {
      listByEvent: async (eventId: string) => {
        registrationEventIds.push(eventId);
        return eventId === selectedEvent?.id
          ? (options.registrations ?? [])
          : [];
      },
    } as unknown as RegistrationRepository,
    categoryRepository: {
      listByEvent: async () => eventCategories,
      listByEventType: async () => {
        typeCategoryCalls += 1;
        return typeCategories;
      },
    } as unknown as CategoryRepository,
    subcategoryRepository: {
      listByCategory: async (categoryId: string) =>
        options.gradeGroups?.[categoryId] ?? [],
    } as unknown as SubcategoryRepository,
    participantDirectory: {
      findById: async (subject: string) => {
        if (options.directoryError) throw options.directoryError;
        return profiles[subject] ?? null;
      },
      ensureAllIds: async () => {}
    } as unknown as ParticipantDirectory,
  };

  return {
    dependencies,
    typeCategoryCalls: () => typeCategoryCalls,
    registrationEventIds: () => registrationEventIds,
  };
}

describe("getEventStatisticsFn", () => {
  test("counts only confirmed registrations and lists every row including cancelled", async () => {
    const programming = category("category-programming", "Програмиране");
    const art = category("category-art", "Изкуство");
    const registrations = [
      registration("student", "student", {
        categoryId: programming.id,
        subcategoryId: "grades-8-9",
        grade: 8,
        schoolId: "school-1",
        settlement: "София",
      }),
      registration("teacher", "teacher", {
        schoolId: "school-1",
        settlement: "Бургас",
      }),
      registration("director", "director", {
        schoolId: "school-2",
        settlement: "София",
      }),
      registration("parent", "parent", { settlement: "Асеновград" }),
      registration("waitlisted", "chaperone", {
        status: "waitlisted",
        schoolId: "school-waitlisted",
        settlement: "Варна",
        categoryId: programming.id,
        subcategoryId: "grades-10-12",
      }),
      registration("cancelled", "student", {
        status: "cancelled_by_participant",
        schoolId: "school-cancelled",
        settlement: "Пловдив",
        categoryId: art.id,
        subcategoryId: "grades-art",
      }),
    ];
    const profiles = {
      "subject-student": profile(
        "subject-student",
        "Яна",
        "Иванова",
        "Борисовна",
      ),
      "subject-teacher": profile("subject-teacher", "Борис", "Борисов"),
      "subject-director": profile("subject-director", "Борис", "Ангелов"),
      "subject-parent": profile("subject-parent", "Анна", "Петрова"),
      "subject-waitlisted": profile(
        "subject-waitlisted",
        "Веселина",
        "Тодорова",
      ),
      "subject-cancelled": profile(
        "subject-cancelled",
        "Георги",
        "Димитров",
      ),
    };
    const { dependencies } = fixture({
      registrations,
      eventCategories: [programming, art],
      gradeGroups: {
        [programming.id]: [
          gradeGroup("grades-8-9", programming.id, "8–9 клас"),
          gradeGroup("grades-10-12", programming.id, "10–12 клас"),
        ],
        [art.id]: [gradeGroup("grades-art", art.id, "Всички класове")],
      },
      profiles,
    });

    const result = await getEventStatisticsFn(
      { idOrSlug: EVENT_ID },
      dependencies,
    );

    expect(result.event).toEqual({
      name: "Състезание",
      slug: "sastezanie",
    });
    // The waitlisted chaperone and the cancelled student are left out of
    // every count.
    expect(result.summary).toEqual({
      totalParticipants: 4,
      schoolCount: 2,
      settlementCount: 3,
    });
    expect(result.byRole).toEqual([
      { role: "student", count: 1 },
      { role: "teacher", count: 1 },
      { role: "director", count: 1 },
      { role: "parent", count: 1 },
      { role: "chaperone", count: 0 },
    ]);
    expect(result.bySettlement).toEqual([
      { settlement: "София", count: 2 },
      { settlement: "Асеновград", count: 1 },
      { settlement: "Бургас", count: 1 },
    ]);
    expect(result.categories).toEqual([
      {
        name: "Програмиране",
        total: 1,
        gradeGroups: [
          { name: "8–9 клас", count: 1 },
          { name: "10–12 клас", count: 0 },
        ],
      },
      {
        name: "Изкуство",
        total: 0,
        gradeGroups: [{ name: "Всички класове", count: 0 }],
      },
    ]);
    expect(
      result.participants.map((participant) => participant.givenName),
    ).toEqual(["Анна", "Борис", "Борис", "Веселина", "Георги", "Яна"]);
    expect(
      result.participants.map((participant) => participant.category),
    ).toEqual(["Родител", "Директор", "Учител", "Придружител", "Изкуство", "Програмиране"]);
    expect(result.participants[1]?.familyName).toBe("Ангелов");
    expect(result.participants[2]?.familyName).toBe("Борисов");
    expect(
      result.participants.find(
        (row) => row.givenName === "Борис" && row.familyName === "Борисов",
      ),
    ).toEqual({
      givenName: "Борис",
      middleName: null,
      familyName: "Борисов",
      settlement: "Бургас",
      grade: null,
      category: "Учител",
      isConfirmed: true,
    });
    // The waitlisted chaperone is listed, but marked as not confirmed.
    expect(
      result.participants.find((row) => row.familyName === "Тодорова"),
    ).toEqual({
      givenName: "Веселина",
      middleName: null,
      familyName: "Тодорова",
      settlement: "Варна",
      grade: null,
      category: "Придружител",
      isConfirmed: false,
    });
    // The cancelled student is listed, but marked as not confirmed.
    expect(
      result.participants.find((row) => row.familyName === "Димитров"),
    ).toEqual({
      givenName: "Георги",
      middleName: null,
      familyName: "Димитров",
      settlement: "Пловдив",
      grade: null,
      category: "Изкуство",
      isConfirmed: false,
    });
    expect(
      result.participants.find((row) => row.givenName === "Яна")?.middleName,
    ).toBe("Б.");
    expect(
      result.participants
        .filter((row) => row.familyName !== "Тодорова" && row.familyName !== "Димитров")
        .every((row) => row.isConfirmed),
    ).toBe(true);

    const serialized = JSON.stringify(result);
    expect(serialized).not.toContain("Борисовна");
    for (const sensitiveField of [
      "eventId",
      "categoryId",
      "subcategoryId",
      "registrationId",
      "logtoSubject",
      "email",
      "phone",
      "guardian",
      "payment",
      "transportation",
      "createdAt",
      "updatedAt",
      "attended",
      "code",
    ]) {
      expect(serialized).not.toContain(`\"${sensitiveField}\"`);
    }
  });

  test("leaves a waitlisted registration out of the counts but lists it flagged", async () => {
    const programming = category("category-programming", "Програмиране");
    const confirmed = registration("confirmed", "student", {
      categoryId: programming.id,
      subcategoryId: "grades-8-9",
      grade: 8,
      schoolId: "school-1",
      settlement: "София",
    });
    const waitlisted = registration("waitlisted", "student", {
      status: "waitlisted",
      categoryId: programming.id,
      subcategoryId: "grades-8-9",
      grade: 8,
      schoolId: "school-1",
      settlement: "София",
    });
    const { dependencies } = fixture({
      registrations: [confirmed, waitlisted],
      eventCategories: [programming],
      gradeGroups: {
        [programming.id]: [
          gradeGroup("grades-8-9", programming.id, "8–9 клас"),
        ],
      },
      profiles: {
        "subject-confirmed": profile("subject-confirmed", "Ана", "Иванова"),
        "subject-waitlisted": profile("subject-waitlisted", "Яна", "Иванова"),
      },
    });

    const result = await getEventStatisticsFn(
      { idOrSlug: EVENT_ID },
      dependencies,
    );

    expect(result.summary).toEqual({
      totalParticipants: 1,
      schoolCount: 1,
      settlementCount: 1,
    });
    expect(result.byRole).toEqual([
      { role: "student", count: 1 },
      { role: "teacher", count: 0 },
      { role: "director", count: 0 },
      { role: "parent", count: 0 },
      { role: "chaperone", count: 0 },
    ]);
    expect(result.bySettlement).toEqual([{ settlement: "София", count: 1 }]);
    expect(result.categories).toEqual([
      {
        name: "Програмиране",
        total: 1,
        gradeGroups: [{ name: "8–9 клас", count: 1 }],
      },
    ]);
    expect(
      result.participants.map((participant) => [
        participant.givenName,
        participant.isConfirmed,
      ]),
    ).toEqual([
      ["Ана", true],
      ["Яна", false],
    ]);
  });

  test("uses event-owned configuration without reading type defaults", async () => {
    const owned = category("owned", "Събитийна категория");
    const fallback = category("fallback", "Типова категория", "");
    const { dependencies, typeCategoryCalls } = fixture({
      eventCategories: [owned],
      typeCategories: [fallback],
    });

    const result = await getEventStatisticsFn(
      { idOrSlug: EVENT_ID },
      dependencies,
    );

    expect(result.categories.map((item) => item.name)).toEqual([
      "Събитийна категория",
    ]);
    expect(typeCategoryCalls()).toBe(0);
  });

  test("never falls back to event-type categories", async () => {
    const fallback = category("fallback", "Типова категория", "");
    const { dependencies, typeCategoryCalls } = fixture({
      registrations: [],
      eventCategories: [],
      typeCategories: [fallback],
    });

    const result = await getEventStatisticsFn(
      { idOrSlug: EVENT_ID },
      dependencies,
    );

    expect(typeCategoryCalls()).toBe(0);
    expect(result.categories).toEqual([]);
  });

  test("keeps a confirmed row when its participant profile is missing", async () => {
    const { dependencies } = fixture({
      registrations: [
        registration("missing", "chaperone", { settlement: "София" }),
      ],
    });

    const result = await getEventStatisticsFn(
      { idOrSlug: EVENT_ID },
      dependencies,
    );

    expect(result.participants).toEqual([
      {
        givenName: null,
        middleName: null,
        familyName: null,
        settlement: "София",
        grade: null,
        category: "Придружител",
        isConfirmed: true,
      },
    ]);
  });

  test("does not hide a participant-directory outage", async () => {
    const { dependencies } = fixture({
      registrations: [registration("student", "student")],
      directoryError: new Error("Logto unavailable"),
    });

    await expect(
      getEventStatisticsFn({ idOrSlug: EVENT_ID }, dependencies),
    ).rejects.toThrow("Logto unavailable");
  });

  test("resolves a non-UUID path segment via the event slug", async () => {
    const registrations = [registration("student", "student")];
    const { dependencies, registrationEventIds } = fixture({ registrations });
    let idLookups = 0;
    dependencies.eventRepository.get = async () => {
      idLookups += 1;
      return event();
    };

    const result = await getEventStatisticsFn(
      { idOrSlug: "sastezanie" },
      dependencies,
    );
    expect(result.event.name).toBe("Състезание");
    expect(result.summary.totalParticipants).toBe(1);
    expect(result.participants).toHaveLength(1);
    expect(idLookups).toBe(0);
    expect(registrationEventIds()).toEqual([EVENT_ID]);
  });

  test("loads registrations by the resolved event UUID for a UUID path segment", async () => {
    const { dependencies, registrationEventIds } = fixture();

    await getEventStatisticsFn({ idOrSlug: EVENT_ID }, dependencies);

    expect(registrationEventIds()).toEqual([EVENT_ID]);
  });

  test("returns the standard not-found error for an unknown slug", async () => {
    const { dependencies } = fixture();

    await expect(
      getEventStatisticsFn({ idOrSlug: "no-such-slug" }, dependencies),
    ).rejects.toBeInstanceOf(EventStatisticsNotFoundError);
  });

  test.each([
    ["missing", null],
    ["draft", event({ status: "draft" })],
  ] as const)(
    "returns the standard not-found error for a %s event",
    async (_label, selectedEvent) => {
      const { dependencies } = fixture({ selectedEvent });

      await expect(
        getEventStatisticsFn({ idOrSlug: EVENT_ID }, dependencies),
      ).rejects.toBeInstanceOf(EventStatisticsNotFoundError);
    },
  );

  test.each(["open", "closed"] as const)(
    "serves an existing %s event",
    async (status) => {
      const { dependencies } = fixture({ selectedEvent: event({ status }) });
      const result = await getEventStatisticsFn(
        { idOrSlug: EVENT_ID },
        dependencies,
      );
      expect(result.event.name).toBe("Състезание");
    },
  );

  test("does not count a student in a grade group if registration categoryId does not match the group's category", async () => {
    const programming = category("category-prog", "Програмиране");
    const art = category("category-art", "Изкуство");
    const progGroup = gradeGroup("prog-8-9", programming.id, "8–9 клас");
    const artGroup = gradeGroup("art-all", art.id, "Всички класове");

    const registrations = [
      registration("inconsistent-student", "student", {
        categoryId: programming.id,
        subcategoryId: artGroup.id,
      }),
    ];

    const { dependencies } = fixture({
      registrations,
      eventCategories: [programming, art],
      gradeGroups: {
        [programming.id]: [progGroup],
        [art.id]: [artGroup],
      },
    });

    const result = await getEventStatisticsFn(
      { idOrSlug: EVENT_ID },
      dependencies,
    );

    const progStats = result.categories.find((c) => c.name === "Програмиране");
    const artStats = result.categories.find((c) => c.name === "Изкуство");

    expect(progStats?.total).toBe(1);
    expect(progStats?.gradeGroups[0]?.count).toBe(0);
    expect(artStats?.total).toBe(0);
    expect(artStats?.gradeGroups[0]?.count).toBe(0);
  });

  test("cold request: bounds lookups while returning all 402 participants including waitlisted and cancelled", async () => {
    let inFlight = 0;
    let peakConcurrency = 0;
    const lookedUpSubjects: string[] = [];

    const mockDirectory: ParticipantDirectory = {
      findById: async (subject: string) => {
        lookedUpSubjects.push(subject);
        inFlight++;
        peakConcurrency = Math.max(peakConcurrency, inFlight);
        await Promise.resolve();
        inFlight--;
        return profile(subject, `Име-${subject}`, `Фамилия-${subject}`);
      },
      ensureAllIds: async () => {}
    } as unknown as ParticipantDirectory;

    const registrations = [
      ...Array.from({ length: 400 }, (_, i) =>
        registration(`subject-${i}`, "student"),
      ),
      registration("waitlisted", "student", { status: "waitlisted" }),
      registration("cancelled", "student", {
        status: "cancelled_by_participant",
      }),
    ];

    const { dependencies } = fixture({ registrations });
    dependencies.participantDirectory = mockDirectory;

    const result = await getEventStatisticsFn(
      { idOrSlug: EVENT_ID },
      dependencies,
    );

    expect(result.summary.totalParticipants).toBe(400);
    expect(result.participants).toHaveLength(402);
    expect(lookedUpSubjects).toHaveLength(402);
    expect(new Set(lookedUpSubjects).size).toBe(402);
    expect(lookedUpSubjects).toContain("subject-waitlisted");
    expect(lookedUpSubjects).toContain("subject-cancelled");
    expect(
      result.participants.find(
        (participant) => participant.givenName === "Име-subject-waitlisted",
      )?.isConfirmed,
    ).toBe(false);
    expect(
      result.participants.find(
        (participant) => participant.givenName === "Име-subject-cancelled",
      )?.isConfirmed,
    ).toBe(false);
    expect(peakConcurrency).toBeLessThanOrEqual(15);
    const names = result.participants.map(
      (participant) => participant.givenName!,
    );
    expect(names).toEqual(
      [...names].sort((left, right) => left.localeCompare(right)),
    );
  });

  test("performs no directory lookups when there are no registrations", async () => {
    let calls = 0;
    const { dependencies } = fixture({
      registrations: [],
    });
    dependencies.participantDirectory = {
      findById: async () => {
        calls++;
        throw new Error("Unexpected lookup");
      },
      ensureAllIds: async () => {}
    } as unknown as ParticipantDirectory;

    const result = await getEventStatisticsFn(
      { idOrSlug: EVENT_ID },
      dependencies,
    );
    expect(result.participants).toEqual([]);
    expect(result.summary.totalParticipants).toBe(0);
    expect(calls).toBe(0);
  });

  test("counts driver towards chaperone in byRole and displays driver with chaperone role", async () => {
    const driver = registration("driver-1", "driver", {
      status: "confirmed",
      settlement: "София",
    });
    const chaperone = registration("chaperone-1", "chaperone", {
      status: "confirmed",
      settlement: "Пловдив",
    });
    const waitlistedDriver = registration("driver-2", "driver", {
      status: "waitlisted",
      settlement: "Варна",
    });
    const cancelledDriver = registration("driver-3", "driver", {
      status: "cancelled_by_admin",
      settlement: "Бургас",
    });

    const { dependencies } = fixture({
      registrations: [driver, chaperone, waitlistedDriver, cancelledDriver],
      profiles: {
        "subject-driver-1": profile("subject-driver-1", "Димитър", "Шофьоров"),
        "subject-chaperone-1": profile("subject-chaperone-1", "Петър", "Придружителев"),
        "subject-driver-2": profile("subject-driver-2", "Иван", "Втори"),
        "subject-driver-3": profile("subject-driver-3", "Стоян", "Трети"),
      },
    });

    const result = await getEventStatisticsFn(
      { idOrSlug: EVENT_ID },
      dependencies,
    );

    // Only the confirmed driver and chaperone are counted.
    expect(result.summary.totalParticipants).toBe(2);
    // driver is not returned in byRole, but counted under chaperone
    expect(result.byRole).toEqual([
      { role: "student", count: 0 },
      { role: "teacher", count: 0 },
      { role: "director", count: 0 },
      { role: "parent", count: 0 },
      { role: "chaperone", count: 2 },
    ]);
    expect(result.byRole.some((r) => (r.role as string) === "driver")).toBe(false);

    // Every driver has category "Придружител"
    for (const participant of result.participants) {
      expect(participant.category).toBe("Придружител");
    }

    const driver1 = result.participants.find((p) => p.givenName === "Димитър");
    expect(driver1?.isConfirmed).toBe(true);

    const driver2 = result.participants.find((p) => p.givenName === "Иван");
    expect(driver2?.isConfirmed).toBe(false);

    const driver3 = result.participants.find((p) => p.givenName === "Стоян");
    expect(driver3?.isConfirmed).toBe(false);
  });

  test("counts schools from drivers, chaperones, and parents correctly in summary", async () => {
    const student = registration("student-1", "student", {
      schoolId: "school-A",
      settlement: "София",
    });
    const driverSameSchool = registration("driver-1", "driver", {
      schoolId: "school-A",
      settlement: "София",
    });
    const driverNewSchool = registration("driver-2", "driver", {
      schoolId: "school-B",
      settlement: "Пловдив",
    });
    const chaperoneSchool = registration("chaperone-1", "chaperone", {
      schoolId: "school-C",
      settlement: "Варна",
    });
    const parentSchool = registration("parent-1", "parent", {
      schoolId: "school-D",
      settlement: "Бургас",
    });
    const parentNoSchool = registration("parent-2", "parent", {
      schoolId: null,
      settlement: "Русе",
    });
    const driverWhitespaceSchool = registration("driver-3", "driver", {
      schoolId: "   ",
      settlement: "Стара Загора",
    });

    const { dependencies } = fixture({
      registrations: [
        student,
        driverSameSchool,
        driverNewSchool,
        chaperoneSchool,
        parentSchool,
        parentNoSchool,
        driverWhitespaceSchool,
      ],
    });

    const result = await getEventStatisticsFn(
      { idOrSlug: EVENT_ID },
      dependencies,
    );

    expect(result.summary.totalParticipants).toBe(7);
    // Distinct non-empty schools are school-A, school-B, school-C, school-D
    expect(result.summary.schoolCount).toBe(4);
  });

  test("cold request: propagates Logto 429 Too Many Requests rate limit error", async () => {
    let callCount = 0;
    const rateLimitError = new Error(
      "429 Too Many Requests: Rate limit exceeded",
    );

    const mockDirectory: ParticipantDirectory = {
      findById: async () => {
        callCount++;
        // Simulate Logto rejecting with 429 when hit with cold concurrent requests
        throw rateLimitError;
      },
      ensureAllIds: async () => {}
    } as unknown as ParticipantDirectory;

    const registrations = Array.from({ length: 50 }, (_, i) =>
      registration(`subject-${i}`, "student"),
    );

    const { dependencies } = fixture({ registrations });
    dependencies.participantDirectory = mockDirectory;

    await expect(
      getEventStatisticsFn({ idOrSlug: EVENT_ID }, dependencies),
    ).rejects.toThrow("429 Too Many Requests");
    expect(callCount).toBeLessThanOrEqual(15);
  });

  describe("additional categories", () => {
    const addTo = (
      reg: Registration,
      categoryId: string,
      subcategoryId: string | null = null,
    ) => {
      reg.participations.push(
        mainParticipationOf(`${reg.id}-${categoryId}`, {
          categoryId,
          subcategoryId,
        }) as never,
      );
      (reg.participations.at(-1) as { isMain: boolean }).isMain = false;
      return reg;
    };

    test("a hidden category and its divisions do not appear at all", async () => {
      const main = category("main", "Програмиране");
      const hidden = category("hidden", "Скрита", EVENT_ID, {
        hiddenFromPublic: true,
      });
      const student = addTo(
        registration("s", "student", { categoryId: main.id }),
        hidden.id,
        "hidden-div",
      );
      const { dependencies } = fixture({
        registrations: [student],
        eventCategories: [main, hidden],
        gradeGroups: { [hidden.id]: [gradeGroup("hidden-div", hidden.id, "Д")] },
      });
      const result = await getEventStatisticsFn({ idOrSlug: EVENT_ID }, dependencies);
      expect(result.categories.map((c) => c.name)).toEqual(["Програмиране"]);
      expect(JSON.stringify(result)).not.toContain("Скрита");
      expect(result.participants[0]?.category).toBe("Програмиране");
    });

    test("a visible additional category counts its people, divisions like grade groups, and nobody twice overall", async () => {
      const main = category("main", "Рецитал");
      const extra = category("extra", "Анекдот", EVENT_ID, { hiddenFromPublic: false });
      const student = addTo(
        registration("s", "student", { categoryId: main.id }),
        extra.id,
        "div-1",
      );
      const teacher = addTo(registration("t", "teacher"), extra.id, "div-1");
      const director = addTo(registration("d", "director"), extra.id);
      const waitlisted = addTo(
        registration("w", "student", { status: "waitlisted", categoryId: main.id }),
        extra.id,
      );
      const { dependencies } = fixture({
        registrations: [student, teacher, director, waitlisted],
        eventCategories: [main, extra],
        gradeGroups: { [extra.id]: [gradeGroup("div-1", extra.id, "Д1")] },
      });
      const result = await getEventStatisticsFn({ idOrSlug: EVENT_ID }, dependencies);
      expect(result.categories).toEqual([
        { name: "Рецитал", total: 1, gradeGroups: [] },
        { name: "Анекдот", total: 3, gradeGroups: [{ name: "Д1", count: 2 }] },
      ]);
      // Each person once, teachers and directors never in the students' figure.
      expect(result.summary.totalParticipants).toBe(3);
      expect(result.byRole.find((r) => r.role === "student")?.count).toBe(1);
      expect(result.byRole.find((r) => r.role === "teacher")?.count).toBe(1);
      expect(result.byRole.find((r) => r.role === "director")?.count).toBe(1);
    });
  });
});
