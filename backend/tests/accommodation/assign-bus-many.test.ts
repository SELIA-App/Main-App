import { describe, expect, test } from "bun:test";
import { assignBusManyFn } from "../../src/app/accommodation/placementFns";
import { makeAccommodationDeps, registration } from "./fakes";

const EVENT = "event-1";

const setup = () =>
  makeAccommodationDeps({
    registrations: [
      registration({ id: "r1" }),
      registration({ id: "r2" }),
      registration({ id: "r3", eventId: "other-event" }),
    ],
    buses: [{ id: "bus-1", eventId: EVENT, name: "Автобус 1" }],
  });

const busOf = (stores: ReturnType<typeof setup>["stores"]) =>
  Object.fromEntries(
    [...stores.busAssignments.rows.values()].map((a) => [a.registrationId, a.busId]),
  );

describe("assignBusManyFn", () => {
  test("puts every one of a selection on the coach, pinned, and takes them off", async () => {
    const { stores, dependencies } = setup();
    await assignBusManyFn(
      { eventId: EVENT, registrationIds: ["r1", "r2", "r1"], busId: "bus-1", pinned: true },
      dependencies,
    );
    expect(busOf(stores)).toEqual({ r1: "bus-1", r2: "bus-1" });
    expect([...stores.busAssignments.rows.values()].every((a) => a.pinned)).toBe(true);

    await assignBusManyFn(
      { eventId: EVENT, registrationIds: ["r1", "r2"], busId: null, pinned: true },
      dependencies,
    );
    expect(busOf(stores)).toEqual({});
  });

  test("a registration of another event fails the change", async () => {
    const { dependencies } = setup();
    await expect(
      assignBusManyFn(
        { eventId: EVENT, registrationIds: ["r1", "r3"], busId: "bus-1", pinned: true },
        dependencies,
      ),
    ).rejects.toThrow();
  });
});
