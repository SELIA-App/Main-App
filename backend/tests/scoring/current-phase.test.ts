import { describe, expect, test } from "bun:test";
import {
  CurrentScoringPhaseInvalidError,
  setCurrentPhaseFn,
} from "../../src/app/scoring/phaseFns";
import type {
  Event,
  EventRepository,
  Phase,
  PhaseRepository,
} from "../../src/core";

function setup(phaseEventId: string | null) {
  let patch: Partial<Event> | undefined;
  const eventRepository = {
    update: async (id: string, value: Partial<Event>) => {
      patch = value;
      return { id, ...value } as Event;
    },
  } as unknown as EventRepository;
  const phaseRepository = {
    get: async () =>
      phaseEventId ? ({ id: "phase-1", eventId: phaseEventId } as Phase) : null,
  } as unknown as PhaseRepository;
  return { dependencies: { eventRepository, phaseRepository }, patch: () => patch };
}

describe("setCurrentPhaseFn", () => {
  test("accepts a phase owned by the event", async () => {
    const { dependencies, patch } = setup("event-1");
    await setCurrentPhaseFn({ eventId: "event-1", phaseId: "phase-1" }, dependencies);
    expect(patch()).toEqual({ currentPhaseId: "phase-1" });
  });

  test("refuses a phase of another event or a missing one", async () => {
    for (const owner of ["event-2", null]) {
      const { dependencies, patch } = setup(owner);
      await expect(
        setCurrentPhaseFn({ eventId: "event-1", phaseId: "phase-1" }, dependencies),
      ).rejects.toBeInstanceOf(CurrentScoringPhaseInvalidError);
      expect(patch()).toBeUndefined();
    }
  });

  test("null clears the current phase", async () => {
    const { dependencies, patch } = setup(null);
    await setCurrentPhaseFn({ eventId: "event-1", phaseId: null }, dependencies);
    expect(patch()).toEqual({ currentPhaseId: null });
  });
});
