import { noLabels } from "../support/category-labels";
import { describe, expect, test } from "bun:test";
import {
  InvalidRegistrationUpdateError,
  updateMyRegistrationFn,
} from "../../src/app/registration/myRegistrationFns";
import { withMainParticipation } from "../support/participations";
import type {
  CategoryRepository,
  Registration,
  RegistrationRepository,
  TransportOptionGroupRepository,
} from "../../src/core";

const existing = withMainParticipation({
  id: "registration-1",
  logtoSubject: "user-1",
  eventId: "11111111-1111-4111-8111-111111111111",
  participationRole: "parent",
  schoolId: "00000000-0000-4000-8000-000000000003",
  region: "София-град",
  settlement: "София",
  tshirtSize: "m",
  tshirtGender: "female",
  transportationType: "personal",
  transportationOptions: null,
  accommodationType: "personal",
  payment: null,
}) as unknown as Registration;

function dependencies(current: Registration = existing) {
  let updateCalls = 0;
  const deps = {
    registrationRepository: {
      findBySubjectAndEvent: async () => current,
      update: async (_id: string, input: Partial<Registration>) => {
        updateCalls += 1;
        return { ...current, ...input };
      },
    } as unknown as RegistrationRepository,
    participationRepository: { updateMain: async () => null },
    categoryRepository: { get: async () => null } as unknown as CategoryRepository,
    categoryLabelRepository: noLabels,
    criterionRepository: { listByEventCategory: async () => [] },
    scoreRepository: { getAll: async () => [] },
    transportOptionGroupRepository: {
      listByEvent: async () => [],
    } as unknown as TransportOptionGroupRepository,
  };
  return { deps, updateCalls: () => updateCalls };
}

describe("updateMyRegistrationFn required-field invariants", () => {
  test("rejects clearing a field required for a complete registration", async () => {
    const { deps, updateCalls } = dependencies();

    await expect(
      updateMyRegistrationFn(
        {
          subject: "user-1",
          eventId: existing.eventId,
          input: { settlement: null },
        },
        deps,
      ),
    ).rejects.toBeInstanceOf(InvalidRegistrationUpdateError);
    expect(updateCalls()).toBe(0);
  });

  test("allows an update when the resulting registration remains complete", async () => {
    const { deps, updateCalls } = dependencies();

    const result = await updateMyRegistrationFn(
      {
        subject: "user-1",
        eventId: existing.eventId,
        input: { tshirtSize: "l" },
      },
      deps,
    );

    expect(result?.tshirtSize).toBe("l");
    expect(updateCalls()).toBe(1);
  });

  test("makes a registration saved without a school pick one on its next edit", async () => {
    const withoutSchool = { ...existing, schoolId: null } as Registration;
    const { deps, updateCalls } = dependencies(withoutSchool);

    await expect(
      updateMyRegistrationFn(
        { subject: "user-1", eventId: existing.eventId, input: { tshirtSize: "l" } },
        deps,
      ),
    ).rejects.toBeInstanceOf(InvalidRegistrationUpdateError);
    expect(updateCalls()).toBe(0);

    const result = await updateMyRegistrationFn(
      {
        subject: "user-1",
        eventId: existing.eventId,
        input: { tshirtSize: "l", schoolId: "00000000-0000-4000-8000-000000000003" },
      },
      deps,
    );
    expect(result?.schoolId).toBe("00000000-0000-4000-8000-000000000003");
  });
});
