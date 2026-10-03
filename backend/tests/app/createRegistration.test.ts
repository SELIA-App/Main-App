import { describe, expect, test } from "bun:test";
import { createRegistrationFn } from "../../src/app/registration/createRegistrationFn";
import type {
  Event,
  EventRepository,
  ParticipantRepository,
  RegistrationForm,
  RegistrationRepository,
  TransportOptionGroup,
  TransportOptionGroupRepository,
} from "../../src/core";
import { InvalidTransportOptionsError } from "../../src/app/accommodation/transportOptionFns";

const openEvent = (id: string): Event =>
  ({
    id,
    status: "open",
    registrationOpensAt: null,
    registrationClosesAt: null,
  }) as unknown as Event;

const form: RegistrationForm = {
  participationRole: "teacher",
  schoolId: "00000000-0000-4000-8000-000000000003",
  region: "София-град",
  settlement: "София",
  tshirtSize: "m",
  tshirtGender: "female",
  transportationType: "personal",
  accommodationType: "personal",
};

/**
 * Deps where the participant already has a fixed global code, so both events
 * should resolve to it. `ensureCode` records how often it was asked.
 */
function deps(code: string, groups: TransportOptionGroup[] = []) {
  let ensureCodeCalls = 0;
  const dependencies = {
    transportOptionGroupRepository: {
      listByEvent: async () => groups,
    } as unknown as TransportOptionGroupRepository,
    eventRepository: {
      get: async (id: string) => openEvent(id),
    } as unknown as EventRepository,
    registrationRepository: {
      findBySubjectAndEvent: async () => null,
      findAdminCancelledBySubjectAndEvent: async () => null,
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

describe("createRegistrationFn — transport options", () => {
  const arrival = {
    id: "g-arrival",
    eventId: "e1",
    transportationType: "organized_plovdiv",
    label: "Кога пристигаш в Пловдив?",
    required: true,
    sortOrder: 0,
    choices: ["преди 12:00", "след 15:00"],
    createdAt: new Date(),
    updatedAt: new Date(),
  } as TransportOptionGroup;

  test("forces group drivers to use personal transport", async () => {
    const { dependencies } = deps("11111", [arrival]);
    const reg = await createRegistrationFn(
      {
        subject: "u1",
        eventId: "e1",
        form: {
          ...form,
          participationRole: "driver",
          transportationType: "organized_plovdiv",
          transportationOptions: { "g-arrival": "след 15:00" },
        },
      },
      dependencies,
    );

    expect(reg.transportationType).toBe("personal");
    expect(reg.transportationOptions).toBeNull();
  });

  test("rejects an organised route missing a required configured answer", async () => {
    const { dependencies } = deps("11111", [arrival]);
    await expect(
      createRegistrationFn(
        {
          subject: "u1",
          eventId: "e1",
          form: { ...form, transportationType: "organized_plovdiv" },
        },
        dependencies,
      ),
    ).rejects.toBeInstanceOf(InvalidTransportOptionsError);
  });

  test("stores the answers when they match the event's configuration", async () => {
    const { dependencies } = deps("11111", [arrival]);
    const reg = await createRegistrationFn(
      {
        subject: "u1",
        eventId: "e1",
        form: {
          ...form,
          transportationType: "organized_plovdiv",
          transportationOptions: { "g-arrival": "след 15:00" },
        },
      },
      dependencies,
    );
    expect(reg.transportationOptions).toEqual({ "g-arrival": "след 15:00" });
  });
});
