import { describe, expect, test } from "bun:test";
import {
  OVERLAP_MS,
  listAdditionalCategoryChangesFn,
  listBoardingChangesFn,
  listCertificateChangesFn,
  listRegistryChangesFn,
  listTurnInChangesFn,
} from "../../src/app/shared/liveChangesFns";
import {
  assignTravelGroupFn,
  setTravelGroupNoteFn,
} from "../../src/app/accommodation/travelGroupFns";
import { additionalParticipationOf, withMainParticipation } from "../support/participations";
import { makeAccommodationDeps, registration as fullRegistration } from "../accommodation/fakes";

const EVENT = "event-1";
const at = (s: number) => new Date(Date.UTC(2026, 10, 4, 10, 0, s));
const registration = (id: string, updatedAt: Date, extra: object = {}) =>
  withMainParticipation({
    id,
    status: "confirmed",
    turnedInAt: null,
    payment: null,
    updatedAt,
    ...extra,
  }) as never;
const noPayments = { participantPaymentRepository: { listByEvent: async () => [] } };
const noAssignments = { busAssignmentRepository: { listByEvent: async () => [] } };
const noCategories = { listByEvent: async () => [] };
const noTravelGroups = {
  travelGroupRepository: { listByEvent: async () => [] },
  travelGroupOverrideRepository: { listByRegistrations: async () => [] },
};

describe("listAdditionalCategoryChangesFn", () => {
  const with_ = additionalParticipationOf("r2", "p2", "poetry");
  with_.updatedAt = at(30);
  const registrations = [
    registration("r1", at(0)),
    {
      ...(registration("r2", at(0), { categoryId: "recital" }) as object),
      participations: [
        ...(registration("r2", at(0), { categoryId: "recital" }) as never as {
          participations: unknown[];
        }).participations,
        with_,
      ],
    } as never,
    registration("r3", at(40), { status: "cancelled_by_admin" }),
  ];
  let categoryReads = 0;
  const deps = {
    registrationRepository: { listByEvent: async () => registrations },
    participantLogisticsRepository: { listByEvent: async () => [] },
    categoryRepository: {
      listByEvent: async () => {
        categoryReads++;
        return [{ id: "poetry", name: "Поезия" }] as never;
      },
    },
    ...noPayments,
    ...noAssignments,
  };

  test("brings a registration whose additional participation was added since", async () => {
    const { changes, cursor } = await listAdditionalCategoryChangesFn(
      { eventId: EVENT, since: at(25), now: at(50) },
      deps,
    );
    expect(cursor).toEqual(at(50));
    expect(changes).toEqual([
      {
        registrationId: "r2",
        active: true,
        categoryId: "recital",
        additionalCategories: [
          { participationId: "p2", categoryId: "poetry", name: "Поезия" },
        ],
      },
      { registrationId: "r3", active: false, categoryId: null, additionalCategories: [] },
    ]);
  });

  test("reads no categories when nothing changed", async () => {
    categoryReads = 0;
    const { changes } = await listAdditionalCategoryChangesFn(
      { eventId: EVENT, since: at(100), now: at(120) },
      deps,
    );
    expect(changes).toEqual([]);
    expect(categoryReads).toBe(0);
  });
});

describe("listTurnInChangesFn", () => {
  const registrations = [
    registration("r1", at(0)),
    registration("r2", at(30), { turnedInAt: at(30) }),
    registration("r3", at(40), { status: "cancelled_by_admin" }),
  ];
  const deps = {
    registrationRepository: { listByEvent: async () => registrations },
    participantGroupRepository: { getAll: async () => [] },
    categoryLabelRepository: { listByIds: async () => [] },
    participantLogisticsRepository: {
      listByEvent: async () =>
        [
          { registrationId: "r1", arrivedAt: at(32), willAttend: true, updatedAt: at(32) },
          { registrationId: "r2", arrivedAt: null, willAttend: false, updatedAt: at(1) },
        ] as never,
    },
    ...noPayments,
    ...noAssignments,
  };

  test("every registration without `since`, the cursor being now", async () => {
    const result = await listTurnInChangesFn({ eventId: EVENT, now: at(50) }, deps);
    expect(result.cursor).toEqual(at(50));
    expect(result.changes.map((c) => c.registrationId)).toEqual(["r1", "r2", "r3"]);
  });

  test("only the ones changed since (an arrival too), with an overlap, cancelled ones inactive, „Няма да дойде“ carried", async () => {
    const since = new Date(at(25).getTime() + OVERLAP_MS);
    const { changes } = await listTurnInChangesFn({ eventId: EVENT, since, now: at(50) }, deps);
    const main = (id: string, turnedInAt: Date | null) => [
      {
        id: `${id}-main`,
        isMain: true,
        categoryId: null,
        subcategoryId: null,
        participantGroup: null,
        categoryLabelName: null,
        turnedInAt,
      },
    ];
    expect(changes).toEqual([
      { registrationId: "r1", active: true, turnedInAt: null, participations: main("r1", null), attended: true, willAttend: true },
      { registrationId: "r2", active: true, turnedInAt: at(30), participations: main("r2", at(30)), attended: false, willAttend: false },
      { registrationId: "r3", active: false, turnedInAt: null, participations: main("r3", null), attended: false, willAttend: true },
    ]);
  });
});

describe("listBoardingChangesFn", () => {
  const deps = {
    registrationRepository: {
      listByEvent: async () => [registration("r1", at(0)), registration("r2", at(0))],
    },
    participantLogisticsRepository: {
      listByEvent: async () =>
        [
          {
            registrationId: "r1",
            boardedAt: at(30),
            willAttend: true,
            logisticsCallStatus: "called",
            updatedAt: at(30),
          },
        ] as never,
    },
    participantPaymentRepository: {
      listByEvent: async () =>
        [{ registrationId: "r2", transportStatus: "paid", updatedAt: at(1) }] as never,
    },
    busAssignmentRepository: {
      listByEvent: async () =>
        [
          { registrationId: "r1", busId: "b1", updatedAt: at(0) },
          { registrationId: "r2", busId: "b2", updatedAt: at(0) },
        ] as never,
    },
    busRepository: {
      listByEvent: async () => [
        { id: "b1", escortSubjects: ["escort"] },
        { id: "b2", escortSubjects: [] },
      ],
    } as never,
    participantDirectory: { findById: async () => null },
    ...noTravelGroups,
  };
  const admin = { type: "user" as const, subject: "admin", scopes: ["logistics:admin"] };

  test("a change to any of the passenger's rows counts", async () => {
    const since = new Date(at(20).getTime() + OVERLAP_MS);
    const { changes } = await listBoardingChangesFn(
      { eventId: EVENT, since, now: at(50), principal: admin },
      deps,
    );
    expect(changes).toEqual([
      {
        registrationId: "r1",
        active: true,
        busId: "b1",
        boardedAt: at(30),
        willAttend: true,
        logisticsCallStatus: "called",
        transportStatus: null,
        payment: null,
        incomplete: false,
      },
    ]);
  });

  test("an escort gets only the passengers of their coach", async () => {
    const { changes } = await listBoardingChangesFn(
      {
        eventId: EVENT,
        now: at(50),
        principal: { type: "user", subject: "escort", scopes: ["logistics:boarding"] },
      },
      deps,
    );
    expect(changes.map((c) => c.registrationId)).toEqual(["r1"]);
  });
});

describe("listTurnInChangesFn: labels", () => {
  test("a changed participation carries its label name, for its own category", async () => {
    const labelled = [
      registration("r1", at(0), { categoryId: "cat", categoryLabelId: "l-design" }),
      registration("r2", at(0), { categoryId: "cat", categoryLabelId: "l-other" }),
    ];
    const { changes } = await listTurnInChangesFn(
      { eventId: EVENT, now: at(50) },
      {
        registrationRepository: { listByEvent: async () => labelled },
        participantGroupRepository: { getAll: async () => [] },
        categoryLabelRepository: {
          listByIds: async () => [
            { id: "l-design", categoryId: "cat", name: "Дизайн" },
            { id: "l-other", categoryId: "elsewhere", name: "Чужд" },
          ],
        } as never,
        participantLogisticsRepository: { listByEvent: async () => [] },
        ...noPayments,
        ...noAssignments,
      },
    );
    expect(changes.map((c) => c.participations.map((p) => p.categoryLabelName))).toEqual([
      ["Дизайн"],
      [null],
    ]);
  });
});

describe("listCertificateChangesFn", () => {
  const deps = {
    registrationRepository: {
      listByEvent: async () => [
        registration("r1", at(0), { certificateStatus: "written" }),
        registration("r2", at(30), { certificateStatus: "not_written" }),
      ],
    },
    participantLogisticsRepository: {
      listByEvent: async () =>
        [{ registrationId: "r1", arrivedAt: at(31), updatedAt: at(31) }] as never,
    },
    ...noPayments,
    ...noAssignments,
  };

  test("a new flag or a new arrival counts", async () => {
    const since = new Date(at(20).getTime() + OVERLAP_MS);
    const { changes } = await listCertificateChangesFn({ eventId: EVENT, since, now: at(50) }, deps);
    expect(changes).toEqual([
      {
        registrationId: "r1",
        active: true,
        participations: [
          { id: "r1-main", isMain: true, categoryId: null, subcategoryId: null, certificateStatus: "written" },
        ],
        attended: true,
      },
      {
        registrationId: "r2",
        active: true,
        participations: [
          { id: "r2-main", isMain: true, categoryId: null, subcategoryId: null, certificateStatus: "not_written" },
        ],
        attended: false,
      },
    ]);
  });

  test("every participation is listed with its own mark, the main one first", async () => {
    const withExtra = registration("r3", at(30), { certificateStatus: "written" }) as {
      participations: unknown[];
    };
    withExtra.participations.push(
      additionalParticipationOf("r3", "r3-extra", "cat-1", { certificateStatus: "not_written" }),
    );
    const { changes } = await listCertificateChangesFn(
      { eventId: EVENT, now: at(50) },
      {
        ...deps,
        registrationRepository: { listByEvent: async () => [withExtra as never] },
      },
    );
    expect(
      changes[0]!.participations.map((p) => [p.id, p.isMain, p.categoryId, p.certificateStatus]),
    ).toEqual([
      ["r3-main", true, null, "written"],
      ["r3-extra", false, "cat-1", "not_written"],
    ]);
  });

  test("a mark on an additional participation alone makes the registration changed", async () => {
    const r = registration("r4", at(0)) as { participations: { updatedAt: Date }[] };
    r.participations.push(
      additionalParticipationOf("r4", "r4-extra", "cat-1", { certificateStatus: "written" }),
    );
    r.participations[1]!.updatedAt = at(45);
    const since = new Date(at(20).getTime() + OVERLAP_MS);
    const { changes } = await listCertificateChangesFn(
      { eventId: EVENT, since, now: at(50) },
      { ...deps, registrationRepository: { listByEvent: async () => [r as never] } },
    );
    expect(changes.map((c) => c.registrationId)).toEqual(["r4"]);
  });
});

describe("listRegistryChangesFn", () => {
  const deps = {
    registrationRepository: {
      listByEvent: async () => [registration("r1", at(0)), registration("r2", at(0))],
    },
    participantLogisticsRepository: {
      listByEvent: async () =>
        [
          {
            registrationId: "r1",
            willAttend: true,
            boardedAt: at(5),
            arrivedAt: at(40),
            note: "с родител",
            updatedAt: at(40),
          },
        ] as never,
    },
    ...noPayments,
    busAssignmentRepository: {
      listByEvent: async () =>
        [
          { registrationId: "r1", busId: "b1", updatedAt: at(0) },
          { registrationId: "r2", busId: "gone", updatedAt: at(35) },
        ] as never,
    },
    busRepository: { listByEvent: async () => [{ id: "b1" }] as never },
    participantDirectory: { findById: async () => null },
    categoryRepository: noCategories,
    ...noTravelGroups,
  };

  test("brings the additional categories, by name", async () => {
    const withExtra = registration("r9", at(45)) as { participations: unknown[] };
    withExtra.participations.push(additionalParticipationOf("r9", "p9", "poetry"));
    const { changes } = await listRegistryChangesFn(
      { eventId: EVENT, now: at(50) },
      {
        ...deps,
        registrationRepository: { listByEvent: async () => [withExtra as never] },
        categoryRepository: {
          listByEvent: async () => [{ id: "poetry", name: "Поезия" }] as never,
        },
      },
    );
    expect(changes[0]!.additionalCategories).toEqual([
      { participationId: "p9", categoryId: "poetry", name: "Поезия" },
    ]);
  });

  test("presence, the note and the coach of the rows changed since", async () => {
    const since = new Date(at(30).getTime() + OVERLAP_MS);
    const { changes } = await listRegistryChangesFn({ eventId: EVENT, since, now: at(50) }, deps);
    expect(changes).toEqual([
      {
        registrationId: "r1",
        active: true,
        busId: "b1",
        willAttend: true,
        boardedAt: at(5),
        arrivedAt: at(40),
        note: "с родител",
        payment: null,
        incomplete: false,
        additionalCategories: [],
      },
      {
        registrationId: "r2",
        active: true,
        busId: null,
        willAttend: true,
        boardedAt: null,
        arrivedAt: null,
        note: null,
        payment: null,
        incomplete: false,
        additionalCategories: [],
      },
    ]);
  });

  test("says whether a replacement's registration is still incomplete", async () => {
    const replacement = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
    const student = {
      participationRole: "student",
      logtoSubject: "new",
      guardianType: "parent",
      parentName: "Георги Иванов",
      parentPhoneNumber: "0888222222",
      categoryId: "c1",
      grade: 10,
      tshirtSize: "m",
      tshirtGender: "male",
      accommodationType: "personal",
      cancellationReason: null,
    };
    const registrations = [
      registration("source", at(0), {
        status: "cancelled_by_admin",
        cancellationReason: `Заменен от Иван Иванов (12345) [ref:${replacement};bus:none|none;group:none|none]`,
      }),
      registration(replacement, at(45), student),
      registration("legacy", at(45), { ...student, parentPhoneNumber: null }),
    ];
    const profile = { middleName: null, birthdate: "2010-05-15", gender: "male" };
    const run = (middleName: string | null) =>
      listRegistryChangesFn(
        { eventId: EVENT, since: new Date(at(40).getTime() + OVERLAP_MS), now: at(50) },
        {
          ...deps,
          registrationRepository: { listByEvent: async () => registrations },
          participantDirectory: {
            findById: async () => ({ ...profile, middleName }) as never,
          },
        },
      );
    const incomplete = async (middleName: string | null) =>
      Object.fromEntries(
        (await run(middleName)).changes.map((c) => [c.registrationId, c.incomplete]),
      );
    expect(await incomplete(null)).toEqual({ [replacement]: true, legacy: true });
    expect(await incomplete("Петров")).toEqual({ [replacement]: false, legacy: true });
  });
});

describe("the payment answers and the travel groups on the desks' polls", () => {
  const admin = { type: "user" as const, subject: "admin", scopes: ["logistics:admin"] };
  const answers = { all: { payerType: "self" as const, transactionType: "cash" as const } };
  const setup = () =>
    makeAccommodationDeps({
      registrations: [
        fullRegistration({ id: "a", schoolId: "school-1", payment: answers }),
        fullRegistration({ id: "b", schoolId: "school-2" }),
      ],
      travelGroups: [
        { id: "group-1", eventId: EVENT, schoolId: "school-1", ownerRegistrationId: null, name: "Първа", note: null },
        { id: "group-2", eventId: EVENT, schoolId: "school-2", ownerRegistrationId: null, name: "Втора", note: null },
      ],
    }).dependencies as never as Parameters<typeof listBoardingChangesFn>[1] &
      Parameters<typeof listRegistryChangesFn>[1] &
      Parameters<typeof assignTravelGroupFn>[1];
  const registryPoll = (deps: ReturnType<typeof setup>) =>
    listRegistryChangesFn({ eventId: EVENT, now: at(50) }, deps);
  const boardingPoll = (deps: ReturnType<typeof setup>) =>
    listBoardingChangesFn({ eventId: EVENT, now: at(50), principal: admin }, deps);

  test("both polls bring the answers given at registration", async () => {
    const deps = setup();
    const of = (changes: { registrationId: string; payment: unknown }[]) =>
      changes.find((c) => c.registrationId === "a")?.payment;
    expect(of((await registryPoll(deps)).changes)).toEqual(answers);
    expect(of((await boardingPoll(deps)).changes)).toEqual(answers);
  });

  test("the group fingerprint stays while nothing changes, and both polls agree", async () => {
    const deps = setup();
    const first = (await registryPoll(deps)).travelGroupsVersion;
    expect((await registryPoll(deps)).travelGroupsVersion).toBe(first);
    expect((await boardingPoll(deps)).travelGroupsVersion).toBe(first);
  });

  test("a move to another group and the return to one's own both change it", async () => {
    const deps = setup();
    const version = async () => (await registryPoll(deps)).travelGroupsVersion;
    const move = (travelGroupId: string | null) =>
      assignTravelGroupFn(
        { eventId: EVENT, registrationId: "a", travelGroupId, assignedBy: "x" },
        deps,
      );
    const before = await version();
    await move("group-2");
    expect(await version()).not.toBe(before);
    // Clearing deletes the override: no row is left to carry a timestamp.
    await move(null);
    expect(await version()).toBe(before);
  });

  test("a group's note changes it", async () => {
    const deps = setup();
    const before = (await boardingPoll(deps)).travelGroupsVersion;
    await setTravelGroupNoteFn(
      { eventId: EVENT, travelGroupId: "group-1", note: "пристигат в 14:00" },
      deps,
    );
    expect((await boardingPoll(deps)).travelGroupsVersion).not.toBe(before);
  });
});
