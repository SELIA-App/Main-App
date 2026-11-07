import { describe, expect, test } from "bun:test";
import {
  OVERLAP_MS,
  listBoardingChangesFn,
  listCertificateChangesFn,
  listRegistryChangesFn,
  listTurnInChangesFn,
} from "../../src/app/shared/liveChangesFns";

const EVENT = "event-1";
const at = (s: number) => new Date(Date.UTC(2026, 10, 4, 10, 0, s));
const registration = (id: string, updatedAt: Date, extra: object = {}) =>
  ({ id, status: "confirmed", turnedInAt: null, updatedAt, ...extra }) as never;

describe("listTurnInChangesFn", () => {
  const registrations = [
    registration("r1", at(0)),
    registration("r2", at(30), { turnedInAt: at(30) }),
    registration("r3", at(40), { status: "cancelled_by_admin" }),
  ];
  const deps = {
    registrationRepository: { listByEvent: async () => registrations },
    participantLogisticsRepository: {
      listByEvent: async () =>
        [{ registrationId: "r1", arrivedAt: at(32), updatedAt: at(32) }] as never,
    },
  };

  test("every registration without `since`, the cursor being now", async () => {
    const result = await listTurnInChangesFn({ eventId: EVENT, now: at(50) }, deps);
    expect(result.cursor).toEqual(at(50));
    expect(result.changes.map((c) => c.registrationId)).toEqual(["r1", "r2", "r3"]);
  });

  test("only the ones changed since (an arrival too), with an overlap, cancelled ones inactive", async () => {
    const since = new Date(at(25).getTime() + OVERLAP_MS);
    const { changes } = await listTurnInChangesFn({ eventId: EVENT, since, now: at(50) }, deps);
    expect(changes).toEqual([
      { registrationId: "r1", active: true, turnedInAt: null, attended: true },
      { registrationId: "r2", active: true, turnedInAt: at(30), attended: false },
      { registrationId: "r3", active: false, turnedInAt: null, attended: false },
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
        [{ registrationId: "r2", transportOnBusStatus: "paid", updatedAt: at(1) }] as never,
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
        transportOnBusStatus: null,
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

describe("listCertificateChangesFn", () => {
  const deps = {
    registrationRepository: {
      listByEvent: async () => [
        registration("r1", at(0), { certificateWritten: true, handwrittenCertificate: false }),
        registration("r2", at(30), { certificateWritten: false, handwrittenCertificate: true }),
      ],
    },
    participantLogisticsRepository: {
      listByEvent: async () =>
        [{ registrationId: "r1", arrivedAt: at(31), updatedAt: at(31) }] as never,
    },
  };

  test("a new flag or a new arrival counts", async () => {
    const since = new Date(at(20).getTime() + OVERLAP_MS);
    const { changes } = await listCertificateChangesFn({ eventId: EVENT, since, now: at(50) }, deps);
    expect(changes).toEqual([
      { registrationId: "r1", active: true, certificateWritten: true, handwrittenCertificate: false, attended: true },
      { registrationId: "r2", active: true, certificateWritten: false, handwrittenCertificate: true, attended: false },
    ]);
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
    busAssignmentRepository: {
      listByEvent: async () =>
        [
          { registrationId: "r1", busId: "b1", updatedAt: at(0) },
          { registrationId: "r2", busId: "gone", updatedAt: at(35) },
        ] as never,
    },
    busRepository: { listByEvent: async () => [{ id: "b1" }] as never },
    participantDirectory: { findById: async () => null },
  };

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
        incomplete: false,
      },
      {
        registrationId: "r2",
        active: true,
        busId: null,
        willAttend: true,
        boardedAt: null,
        arrivedAt: null,
        note: null,
        incomplete: false,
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
