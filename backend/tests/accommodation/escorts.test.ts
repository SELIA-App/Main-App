import { describe, expect, test } from "bun:test";
import {
  assertEscortsPassengerFn,
  EscortTakenError,
  NotYourCoachError,
  setBusEscortsFn,
} from "../../src/app/accommodation/escortFns";
import { listParticipantsFn } from "../../src/app/registration/listParticipantsFn";
import type { Principal } from "../../src/core";
import { makeAccommodationDeps, registration } from "./fakes";

const EVENT = "event-1";

const bus = (id: string, escortSubjects: string[]) => ({
  id,
  eventId: EVENT,
  name: `Coach ${id}`,
  operator: null,
  capacity: null,
  transportationType: "organized_bus",
  departurePoint: null,
  departsAt: null,
  escortSubjects,
});

function setup() {
  return makeAccommodationDeps({
    buses: [bus("b1", ["escort-1"]), bus("b2", [])],
    registrations: [registration({ id: "r1" }), registration({ id: "r2" })],
    busAssignments: [
      { id: "a1", eventId: EVENT, registrationId: "r1", busId: "b1", source: "manual", pinned: true, runId: null },
      { id: "a2", eventId: EVENT, registrationId: "r2", busId: "b2", source: "manual", pinned: true, runId: null },
    ],
  });
}

const principal = (subject: string, ...scopes: string[]): Principal => ({
  type: "user",
  subject,
  scopes,
});

describe("setBusEscortsFn", () => {
  test("replaces a coach's escorts", async () => {
    const { dependencies } = setup();
    const updated = await setBusEscortsFn(
      { eventId: EVENT, busId: "b2", subjects: ["escort-2", "escort-2"] },
      dependencies,
    );
    expect(updated.escortSubjects).toEqual(["escort-2"]);
  });

  test("an account escorts at most one coach per event", async () => {
    const { dependencies } = setup();
    await expect(
      setBusEscortsFn(
        { eventId: EVENT, busId: "b2", subjects: ["escort-1"] },
        dependencies,
      ),
    ).rejects.toThrow(EscortTakenError);
  });
});

describe("assertEscortsPassengerFn", () => {
  const check = (registrationId: string, who: Principal) =>
    assertEscortsPassengerFn(
      { eventId: EVENT, registrationId, principal: who },
      setup().dependencies,
    );

  test("an escort acts on their own coach's passengers", async () => {
    await expect(check("r1", principal("escort-1", "logistics:boarding"))).resolves.toBeUndefined();
  });

  test("an escort is refused for another coach's passenger", async () => {
    await expect(check("r2", principal("escort-1", "logistics:boarding"))).rejects.toThrow(NotYourCoachError);
  });

  test("an escort without a coach is refused", async () => {
    await expect(check("r1", principal("escort-9", "logistics:boarding"))).rejects.toThrow(NotYourCoachError);
  });

  test("the logistics admin acts on every coach", async () => {
    await expect(check("r2", principal("admin", "logistics:admin"))).resolves.toBeUndefined();
  });
});

describe("participant list for an escort", () => {
  const list = (subject: string, ...scopes: string[]) =>
    listParticipantsFn(
      { eventId: EVENT, scopes, subject, includeCancelled: false },
      setup().dependencies,
    );

  test("an escort sees only their coach's passengers", async () => {
    const { participants } = await list("escort-1", "logistics:boarding");
    expect(participants.map((row) => row.id)).toEqual(["r1"]);
  });

  test("an escort without a coach sees nobody", async () => {
    const { participants } = await list("escort-9", "logistics:boarding");
    expect(participants).toEqual([]);
  });

  test("the logistics admin sees everyone", async () => {
    const { participants } = await list("admin", "logistics:admin");
    expect(participants.map((row) => row.id)).toEqual(["r1", "r2"]);
  });
});
