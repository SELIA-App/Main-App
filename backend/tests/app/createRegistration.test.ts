import { describe, expect, test } from "bun:test";
import { createRegistrationFn } from "../../src/app/registration/createRegistrationFn";
import type {
  Event,
  EventRepository,
  ParticipantRepository,
  RegistrationForm,
  RegistrationRepository,
} from "../../src/core";

const openEvent = (id: string): Event =>
  ({
    id,
    status: "open",
    registrationOpensAt: null,
    registrationClosesAt: null,
  }) as unknown as Event;

const form: RegistrationForm = { participationRole: "teacher" };

/**
 * Deps where the participant already has a fixed global code, so both events
 * should resolve to it. `ensureCode` records how often it was asked.
 */
function deps(code: string) {
  let ensureCodeCalls = 0;
  const dependencies = {
    eventRepository: {
      get: async (id: string) => openEvent(id),
    } as unknown as EventRepository,
    registrationRepository: {
      findBySubjectAndEvent: async () => null,
      create: async (data: Record<string, unknown>) => ({ id: "r", ...data }),
    } as unknown as RegistrationRepository,
    participantRepository: {
      ensureCode: async () => {
        ensureCodeCalls += 1;
        return code;
      },
    } as unknown as ParticipantRepository,
  };
  return { dependencies, ensureCodeCalls: () => ensureCodeCalls };
}

describe("createRegistrationFn — participant code", () => {
  test("uses the participant's global code as the registration code", async () => {
    const { dependencies } = deps("13579");
    const reg = await createRegistrationFn(
      { subject: "u1", eventId: "e1", form },
      dependencies,
    );
    expect((reg as { code: string }).code).toBe("13579");
  });

  test("same participant gets the SAME code across different events", async () => {
    const { dependencies, ensureCodeCalls } = deps("24680");

    const a = await createRegistrationFn(
      { subject: "u1", eventId: "eventA", form },
      dependencies,
    );
    const b = await createRegistrationFn(
      { subject: "u1", eventId: "eventB", form },
      dependencies,
    );

    expect((a as { code: string }).code).toBe("24680");
    expect((b as { code: string }).code).toBe("24680");
    expect((a as { eventId: string }).eventId).not.toBe(
      (b as { eventId: string }).eventId,
    );
    // The code comes from the participant, resolved per registration.
    expect(ensureCodeCalls()).toBe(2);
  });
});
