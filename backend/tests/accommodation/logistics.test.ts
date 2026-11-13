import { describe, expect, test } from "bun:test";
import {
  issueBadgeFn,
  setArrivalStatusFn,
  setAttendanceIntentFn,
  setBoardingFn,
  markNotBoardedManyFn,
  setCallStatusFn,
  setCoachNotComingFn,
  setLogisticsCallStatusFn,
  BoardedNotComingError,
  NotComingLockedError,
  PaymentFieldAccessError,
  setParticipantPaymentFn,
  setStaffNoteFn,
} from "../../src/app/accommodation/logisticsFns";
import {
  deriveArrivalStatus,
  setStaffNoteBodySchema,
  STAFF_NOTE_MAX_LENGTH,
} from "../../src/core";
import { makeAccommodationDeps, registration } from "./fakes";

/**
 * Presence is stored as orthogonal facts and projected onto the UI's single
 * status (docs/accommodation-phase0.md Q16/Q17). These specs pin the projection
 * in both directions, and the isolation between the views that share the row.
 */

const EVENT = "event-1";
const AT = new Date("2026-08-01T08:00:00Z");

const setup = () =>
  makeAccommodationDeps({
    registrations: [
      registration({ id: "r1" }),
      registration({ id: "r2", eventId: "other-event" }),
    ],
  });

describe("deriveArrivalStatus", () => {
  test("projects the four legacy states", () => {
    expect(
      deriveArrivalStatus({ willAttend: true, boardedAt: null, arrivedAt: null }),
    ).toBe("not_boarded");
    expect(
      deriveArrivalStatus({ willAttend: true, boardedAt: AT, arrivedAt: null }),
    ).toBe("boarded");
    expect(
      deriveArrivalStatus({ willAttend: true, boardedAt: AT, arrivedAt: AT }),
    ).toBe("arrived");
    expect(
      deriveArrivalStatus({ willAttend: false, boardedAt: null, arrivedAt: null }),
    ).toBe("not_coming");
  });

  test("not-coming outranks any stamp, arrival outranks boarding", () => {
    expect(
      deriveArrivalStatus({ willAttend: false, boardedAt: AT, arrivedAt: AT }),
    ).toBe("not_coming");
    expect(
      deriveArrivalStatus({ willAttend: true, boardedAt: null, arrivedAt: AT }),
    ).toBe("arrived");
  });
});

describe("setArrivalStatusFn", () => {
  const cases = [
    "not_boarded",
    "boarded",
    "arrived",
    "not_coming",
  ] as const;

  for (const status of cases) {
    test(`round-trips "${status}" through the stored facts`, async () => {
      const { dependencies } = setup();
      const state = await setArrivalStatusFn(
        {
          eventId: EVENT,
          registrationId: "r1",
          status,
          actor: "desk",
          at: AT,
        },
        dependencies,
      );

      expect(deriveArrivalStatus(state)).toBe(status);
    });
  }

  test("marking arrived keeps an earlier boarding stamp", async () => {
    // Someone who boarded a coach and then arrived is both.
    const { dependencies } = setup();
    await setBoardingFn(
      { eventId: EVENT, registrationId: "r1", boarded: true, actor: "bus", at: AT },
      dependencies,
    );
    const state = await setArrivalStatusFn(
      {
        eventId: EVENT,
        registrationId: "r1",
        status: "arrived",
        actor: "desk",
        at: AT,
      },
      dependencies,
    );

    expect(state.boardedAt).toEqual(AT);
    expect(state.boardedBy).toBe("bus");
    expect(state.arrivedAt).toEqual(AT);
  });

  test("not_boarded undoes a mis-scan", async () => {
    const { dependencies } = setup();
    await setBoardingFn(
      { eventId: EVENT, registrationId: "r1", boarded: true, actor: "bus", at: AT },
      dependencies,
    );
    const state = await setArrivalStatusFn(
      {
        eventId: EVENT,
        registrationId: "r1",
        status: "not_boarded",
        actor: "desk",
        at: AT,
      },
      dependencies,
    );

    expect(state.boardedAt).toBeNull();
    expect(state.arrivedAt).toBeNull();
  });

  test("a registration from another event is rejected", async () => {
    const { dependencies } = setup();
    await expect(
      setArrivalStatusFn(
        {
          eventId: EVENT,
          registrationId: "r2",
          status: "arrived",
          actor: "desk",
          at: AT,
        },
        dependencies,
      ),
    ).rejects.toThrow(/не е намерена в това състезание/);
  });
});

describe("markNotBoardedManyFn", () => {
  test("marks every one of a selection not aboard, once each", async () => {
    const { dependencies } = makeAccommodationDeps({
      registrations: [registration({ id: "r1" }), registration({ id: "r3" })],
    });
    for (const registrationId of ["r1", "r3"]) {
      await setBoardingFn(
        { eventId: EVENT, registrationId, boarded: true, actor: "bus", at: AT },
        dependencies,
      );
    }
    const states = await markNotBoardedManyFn(
      {
        eventId: EVENT,
        registrationIds: ["r1", "r3", "r1"],
        actor: "admin",
        at: AT,
      },
      dependencies,
    );
    expect(states.map((s) => s.registrationId)).toEqual(["r1", "r3"]);
    expect(states.every((s) => s.boardedAt === null && s.boardedBy === null)).toBe(true);
  });

  test("a registration of another event fails the change", async () => {
    const { dependencies } = setup();
    await expect(
      markNotBoardedManyFn(
        {
          eventId: EVENT,
          registrationIds: ["r1", "r2"],
          actor: "admin",
          at: AT,
        },
        dependencies,
      ),
    ).rejects.toThrow(/не е намерена в това състезание/);
  });
});

describe("view isolation on the shared row", () => {
  test("boarding does not clobber an arrival recorded at the desk", async () => {
    // Both views write one participant_logistics row; the partial upsert is what
    // keeps them from overwriting each other.
    const { dependencies } = setup();

    await setArrivalStatusFn(
      {
        eventId: EVENT,
        registrationId: "r1",
        status: "arrived",
        actor: "desk",
        at: AT,
      },
      dependencies,
    );
    const state = await setBoardingFn(
      {
        eventId: EVENT,
        registrationId: "r1",
        boarded: true,
        actor: "bus",
        at: AT,
      },
      dependencies,
    );

    expect(state.arrivedAt).toEqual(AT);
    expect(state.arrivedBy).toBe("desk");
    expect(state.boardedAt).toEqual(AT);
  });

  test("the attendance toggle leaves presence stamps alone", async () => {
    const { dependencies } = setup();
    await setBoardingFn(
      { eventId: EVENT, registrationId: "r1", boarded: true, actor: "bus", at: AT },
      dependencies,
    );
    const state = await setAttendanceIntentFn(
      { eventId: EVENT, registrationId: "r1", willAttend: false },
      dependencies,
    );

    expect(state.willAttend).toBe(false);
    expect(state.boardedAt).toEqual(AT);
  });
});

describe("issueBadgeFn", () => {
  test("issuing a badge also marks the participant arrived", async () => {
    // You cannot collect a badge without being there.
    const { dependencies } = setup();
    const state = await issueBadgeFn(
      {
        eventId: EVENT,
        registrationId: "r1",
        issued: true,
        actor: "desk",
        at: AT,
      },
      dependencies,
    );

    expect(state.badgeIssuedAt).toEqual(AT);
    expect(state.badgeIssuedBy).toBe("desk");
    expect(deriveArrivalStatus(state)).toBe("arrived");
  });

  test("un-issuing clears only the badge, not the arrival", async () => {
    const { dependencies } = setup();
    await issueBadgeFn(
      { eventId: EVENT, registrationId: "r1", issued: true, actor: "desk", at: AT },
      dependencies,
    );
    const state = await issueBadgeFn(
      { eventId: EVENT, registrationId: "r1", issued: false, actor: "desk", at: AT },
      dependencies,
    );

    expect(state.badgeIssuedAt).toBeNull();
    expect(deriveArrivalStatus(state)).toBe("arrived");
  });
});

describe("setParticipantPaymentFn", () => {
  const DESK = ["accommodation:rooms"];
  const ESCORT = ["logistics:boarding"];

  test("the escort's transport write leaves the accommodation payment alone", async () => {
    const { dependencies } = setup();

    await setParticipantPaymentFn(
      {
        eventId: EVENT,
        registrationId: "r1",
        input: { accommodationStatus: "bank_transfer", transportStatus: "proforma" },
        actor: "hotel",
        scopes: DESK,
      },
      dependencies,
    );
    const payment = await setParticipantPaymentFn(
      {
        eventId: EVENT,
        registrationId: "r1",
        input: { transportStatus: "cash" },
        actor: "bus",
        scopes: ESCORT,
      },
      dependencies,
    );

    expect(payment.accommodationStatus).toBe("bank_transfer");
    expect(payment.transportStatus).toBe("cash");
  });

  test("a desk overwrites what the escort recorded", async () => {
    const { dependencies } = setup();
    await setParticipantPaymentFn(
      {
        eventId: EVENT,
        registrationId: "r1",
        input: { transportStatus: "paid_outbound" },
        actor: "bus",
        scopes: ESCORT,
      },
      dependencies,
    );
    const payment = await setParticipantPaymentFn(
      {
        eventId: EVENT,
        registrationId: "r1",
        input: { transportStatus: "bank_transfer" },
        actor: "hotel",
        scopes: DESK,
      },
      dependencies,
    );
    expect(payment.transportStatus).toBe("bank_transfer");
  });

  test("an explicit null clears a status back to not-set", async () => {
    const { dependencies } = setup();
    await setParticipantPaymentFn(
      {
        eventId: EVENT,
        registrationId: "r1",
        input: { transportStatus: "cash" },
        actor: "bus",
        scopes: ESCORT,
      },
      dependencies,
    );
    const payment = await setParticipantPaymentFn(
      {
        eventId: EVENT,
        registrationId: "r1",
        input: { transportStatus: null },
        actor: "bus",
        scopes: ESCORT,
      },
      dependencies,
    );

    expect(payment.transportStatus).toBeNull();
  });

  test("an escort may not write accommodationStatus", async () => {
    const { dependencies } = setup();
    await expect(
      setParticipantPaymentFn(
        {
          eventId: EVENT,
          registrationId: "r1",
          input: { accommodationStatus: "cash" },
          actor: "bus",
          scopes: ESCORT,
        },
        dependencies,
      ),
    ).rejects.toThrow(PaymentFieldAccessError);
  });

  test("a caller with neither a desk nor logistics may not write transport", async () => {
    const { dependencies } = setup();
    await expect(
      setParticipantPaymentFn(
        {
          eventId: EVENT,
          registrationId: "r1",
          input: { transportStatus: "cash" },
          actor: "someone",
          scopes: ["events:admin"],
        },
        dependencies,
      ),
    ).rejects.toThrow(PaymentFieldAccessError);
  });

  test("the logistics admin writes transport", async () => {
    const { dependencies } = setup();
    const payment = await setParticipantPaymentFn(
      {
        eventId: EVENT,
        registrationId: "r1",
        input: { transportStatus: "paid_return" },
        actor: "admin",
        scopes: ["logistics:admin"],
      },
      dependencies,
    );
    expect(payment.transportStatus).toBe("paid_return");
  });
});

describe("call status and staff note", () => {
  test("setting the call status leaves presence and the note alone", async () => {
    const { dependencies } = setup();
    await setArrivalStatusFn(
      { eventId: EVENT, registrationId: "r1", status: "arrived", actor: "desk", at: AT },
      dependencies,
    );
    await setStaffNoteFn(
      { eventId: EVENT, registrationId: "r1", note: "настанени заедно" },
      dependencies,
    );
    const state = await setCallStatusFn(
      { eventId: EVENT, registrationId: "r1", callStatus: "call_again" },
      dependencies,
    );

    expect(state.callStatus).toBe("call_again");
    expect(state.note).toBe("настанени заедно");
    expect(state.arrivedAt).toEqual(AT);
  });

  test("the call status is set, not cycled: repeating a write is idempotent", async () => {
    const { dependencies } = setup();
    const payload = { eventId: EVENT, registrationId: "r1", callStatus: "called" } as const;
    await setCallStatusFn(payload, dependencies);
    const state = await setCallStatusFn(payload, dependencies);
    expect(state.callStatus).toBe("called");
  });

  test("a null note clears it", async () => {
    const { dependencies } = setup();
    await setStaffNoteFn({ eventId: EVENT, registrationId: "r1", note: "x" }, dependencies);
    const state = await setStaffNoteFn(
      { eventId: EVENT, registrationId: "r1", note: null },
      dependencies,
    );
    expect(state.note).toBeNull();
  });

  test("writes are refused for a registration from another event", async () => {
    const { dependencies } = setup();
    await expect(
      setCallStatusFn(
        { eventId: EVENT, registrationId: "r2", callStatus: "called" },
        dependencies,
      ),
    ).rejects.toThrow("Регистрацията не е намерена в това състезание");
    await expect(
      setStaffNoteFn({ eventId: EVENT, registrationId: "r2", note: "x" }, dependencies),
    ).rejects.toThrow("Регистрацията не е намерена в това състезание");
  });

  test("the note body trims, collapses blank to null and caps its length", () => {
    expect(setStaffNoteBodySchema.parse({ note: "  стая 12  " }).note).toBe("стая 12");
    expect(setStaffNoteBodySchema.parse({ note: "   " }).note).toBeNull();
    expect(setStaffNoteBodySchema.parse({ note: null }).note).toBeNull();
    expect(
      setStaffNoteBodySchema.safeParse({ note: "a".repeat(STAFF_NOTE_MAX_LENGTH + 1) })
        .success,
    ).toBe(false);
  });
});

describe("Logistics' call status and „Няма да дойде“ on the coach", () => {
  const ESCORT = ["logistics:boarding"];
  const notComing = (dependencies: ReturnType<typeof setup>["dependencies"]) =>
    setCoachNotComingFn(
      {
        eventId: EVENT,
        registrationId: "r1",
        input: { notComing: true },
        actor: "escort",
        at: AT,
      },
      dependencies,
    );

  test("the two call statuses are independent", async () => {
    const { dependencies } = setup();
    await setCallStatusFn(
      { eventId: EVENT, registrationId: "r1", callStatus: "call_again" },
      dependencies,
    );
    const state = await setLogisticsCallStatusFn(
      { eventId: EVENT, registrationId: "r1", callStatus: "called" },
      dependencies,
    );
    expect(state.callStatus).toBe("call_again");
    expect(state.logisticsCallStatus).toBe("called");
  });

  test("marking „Няма да дойде“ is the shared fact and records the call as made", async () => {
    const { dependencies } = setup();
    await setCallStatusFn(
      { eventId: EVENT, registrationId: "r1", callStatus: "not_called" },
      dependencies,
    );
    const state = await notComing(dependencies);
    expect(state.willAttend).toBe(false);
    expect(state.logisticsCallStatus).toBe("called");
    expect(state.callStatus).toBe("not_called");
    expect(deriveArrivalStatus(state)).toBe("not_coming");
  });

  test("someone marked aboard cannot be marked „Няма да дойде“", async () => {
    const { dependencies } = setup();
    await setBoardingFn(
      { eventId: EVENT, registrationId: "r1", boarded: true, actor: "escort", at: AT },
      dependencies,
    );
    await expect(notComing(dependencies)).rejects.toBeInstanceOf(BoardedNotComingError);
  });

  test("while marked, boarding, the call and transport paid on the bus are locked", async () => {
    const { dependencies } = setup();
    await notComing(dependencies);
    await expect(
      setBoardingFn(
        { eventId: EVENT, registrationId: "r1", boarded: true, actor: "escort", at: AT },
        dependencies,
      ),
    ).rejects.toBeInstanceOf(NotComingLockedError);
    await expect(
      setLogisticsCallStatusFn(
        { eventId: EVENT, registrationId: "r1", callStatus: "call_again" },
        dependencies,
      ),
    ).rejects.toBeInstanceOf(NotComingLockedError);
    await expect(
      setParticipantPaymentFn(
        {
          eventId: EVENT,
          registrationId: "r1",
          input: { transportStatus: "cash" },
          actor: "escort",
          scopes: ESCORT,
        },
        dependencies,
      ),
    ).rejects.toBeInstanceOf(NotComingLockedError);
  });

  test("the desks' own fields stay free while marked", async () => {
    const { dependencies } = setup();
    await notComing(dependencies);
    const payment = await setParticipantPaymentFn(
      {
        eventId: EVENT,
        registrationId: "r1",
        input: { accommodationStatus: "cash", transportStatus: "bank_transfer" },
        actor: "hotel",
        scopes: ["accommodation:rooms"],
      },
      dependencies,
    );
    expect(payment.accommodationStatus).toBe("cash");
    expect(payment.transportStatus).toBe("bank_transfer");
    const state = await setCallStatusFn(
      { eventId: EVENT, registrationId: "r1", callStatus: "called" },
      dependencies,
    );
    expect(state.callStatus).toBe("called");
  });

  test("undoing only clears the mark, or also marks them aboard", async () => {
    const { dependencies } = setup();
    await notComing(dependencies);
    const cleared = await setCoachNotComingFn(
      {
        eventId: EVENT,
        registrationId: "r1",
        input: { notComing: false, board: false },
        actor: "escort",
        at: AT,
      },
      dependencies,
    );
    expect(cleared.willAttend).toBe(true);
    expect(cleared.boardedAt ?? null).toBeNull();

    await notComing(dependencies);
    const boarded = await setCoachNotComingFn(
      {
        eventId: EVENT,
        registrationId: "r1",
        input: { notComing: false, board: true },
        actor: "escort",
        at: AT,
      },
      dependencies,
    );
    expect(boarded.willAttend).toBe(true);
    expect(boarded.boardedAt).toEqual(AT);
    expect(boarded.boardedBy).toBe("escort");
  });

  test("not aboard can still be recorded for someone marked", async () => {
    const { dependencies } = setup();
    await notComing(dependencies);
    const state = await setBoardingFn(
      { eventId: EVENT, registrationId: "r1", boarded: false, actor: "escort", at: AT },
      dependencies,
    );
    expect(state.willAttend).toBe(false);
  });
});
