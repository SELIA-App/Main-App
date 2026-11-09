import type {
  CategoryLabelRepository,
  CategoryRepository,
  CriterionRepository,
  ParticipantLogisticsRepository,
  ParticipantRegistration,
  ParticipationRepository,
  Registration,
  RegistrationRepository,
  ScoreRepository,
  TransportOptionGroupRepository,
  UpdateMyRegistration,
} from "../../core";
import {
  DomainError,
  mainParticipation,
  registrationFormSchema,
  splitMainParticipationFields,
  toRegistrationResponse,
} from "../../core";
import { assertTransportOptionsFn } from "../accommodation/transportOptionFns";
import { resolveMainLabelChangeFn } from "../category/categoryLabelRule";
import {
  assertMainCategoryFitsRole,
  assertMainCategoryIdAllowedFn,
} from "../category/mainCategoryRule";
import {
  assertMainParticipationHasNoWork,
  assertNotHeldAsAdditional,
  MAIN_CATEGORY_HAS_WORK_FOR_PARTICIPANT,
  MainCategoryChangeBlockedError,
  participationsLeftWithoutRequirement,
} from "../participation/mainCategoryChange";

export class InvalidRegistrationUpdateError extends DomainError {
  readonly status = 400 as const;

  constructor(readonly issues: unknown) {
    super("Невалидни данни за промяна на регистрацията");
  }
}

interface Dependencies {
  registrationRepository: RegistrationRepository;
}

/**
 * Re-validates transport answers when an update touches the route or the
 * answers. Merges with the stored registration so a partial edit is judged on
 * the resulting state, and clears stale answers when the route becomes
 * `personal`. Untouched updates skip the check, so a legacy registration
 * (pre-options) can still edit other fields. `enforceRequired: false` is the
 * staff mode: answers must still be real choices, but none is mandatory.
 */
export async function withCheckedTransportOptions<
  T extends {
    participationRole?: string;
    transportationType?: string | null;
    transportationOptions?: Record<string, string> | null;
  },
>(
  existing: Registration,
  input: T,
  dependencies: { transportOptionGroupRepository: TransportOptionGroupRepository },
  { enforceRequired = true }: { enforceRequired?: boolean } = {},
): Promise<T> {
  const isDriver =
    (input.participationRole ?? existing.participationRole) === "driver";
  const normalizedInput = isDriver
    ? { ...input, transportationType: "personal", transportationOptions: null }
    : input;
  const touchesRoute = "transportationType" in normalizedInput;
  const touchesOptions = "transportationOptions" in normalizedInput;
  if (!touchesRoute && !touchesOptions) return input;

  const transportationType = touchesRoute
    ? normalizedInput.transportationType
    : existing.transportationType;
  const transportationOptions = touchesOptions
    ? normalizedInput.transportationOptions
    : transportationType === "personal" || transportationType == null
      ? null
      : existing.transportationOptions;

  await assertTransportOptionsFn(
    {
      eventId: existing.eventId,
      transportationType,
      transportationOptions,
      enforceRequired,
    },
    dependencies,
  );
  return {
    ...normalizedInput,
    transportationOptions: transportationOptions ?? null,
  };
}

/**
 * A registration with `attended`, derived from the arrival the Registry
 * recorded: the participant's status track shows it.
 */
export async function withAttendedFn(
  registration: Registration,
  dependencies: {
    participantLogisticsRepository: ParticipantLogisticsRepository;
    categoryRepository: Pick<CategoryRepository, "listByEvent">;
  },
): Promise<ParticipantRegistration> {
  const logistics =
    await dependencies.participantLogisticsRepository.findByRegistration(
      registration.id,
    );
  const additional = registration.participations.filter((p) => !p.isMain);
  // Names are read only when there is something to name.
  const categoryNames = new Map(
    additional.length > 0
      ? (await dependencies.categoryRepository.listByEvent(registration.eventId)).map(
          (category) => [category.id, category.name],
        )
      : [],
  );
  return {
    ...toRegistrationResponse(registration),
    attended: logistics?.arrivedAt != null,
    additionalCategories: additional.flatMap((p) =>
      p.categoryId
        ? [{ id: p.categoryId, name: categoryNames.get(p.categoryId) ?? "—" }]
        : [],
    ),
  };
}

/** The caller's own registrations across all events (active or cancelled by admin). */
export async function listMyRegistrationsFn(
  payload: { subject: string },
  dependencies: Dependencies,
): Promise<Registration[]> {
  const registrations =
    await dependencies.registrationRepository.listBySubject(payload.subject);
  return registrations.filter((r) => r.status !== "cancelled_by_participant");
}

/** The caller's own registration for an event, or null. */
export async function getMyRegistrationFn(
  payload: { subject: string; eventId: string },
  dependencies: Dependencies,
): Promise<Registration | null> {
  return dependencies.registrationRepository.findBySubjectAndEvent(
    payload.subject,
    payload.eventId,
  );
}

/** Edit the caller's own enrollment. Returns null if they have no registration. */
export async function updateMyRegistrationFn(
  payload: { subject: string; eventId: string; input: UpdateMyRegistration },
  dependencies: Dependencies & {
    transportOptionGroupRepository: TransportOptionGroupRepository;
    participationRepository: Pick<ParticipationRepository, "updateMain">;
    categoryRepository: Pick<CategoryRepository, "get">;
    categoryLabelRepository: Pick<CategoryLabelRepository, "listByCategory">;
    criterionRepository: Pick<CriterionRepository, "listByEventCategory">;
    scoreRepository: Pick<ScoreRepository, "getAll">;
  },
): Promise<Registration | null> {
  const existing =
    await dependencies.registrationRepository.findBySubjectAndEvent(
      payload.subject,
      payload.eventId,
    );
  if (!existing) return null;
  const input = await withCheckedTransportOptions(
    existing,
    payload.input,
    dependencies,
  );
  // Judged flat, as the form is: the category and bracket come from the main participation.
  const result = registrationFormSchema.safeParse({
    ...toRegistrationResponse(existing),
    ...input,
  });
  if (!result.success) {
    throw new InvalidRegistrationUpdateError(result.error.issues);
  }
  const { registration, participation } = splitMainParticipationFields(input);
  assertMainCategoryFitsRole(
    {
      participationRole: input.participationRole ?? existing.participationRole,
      categoryId:
        participation.categoryId !== undefined
          ? participation.categoryId
          : mainParticipation(existing).categoryId,
    },
    {
      participationRole: existing.participationRole,
      categoryId: mainParticipation(existing).categoryId,
    },
  );
  await guardOwnMainCategoryChange(existing, participation.categoryId, dependencies);
  // Undefined: the edit touches neither the category nor the label.
  const categoryLabelId = await resolveMainLabelChangeFn(
    mainParticipation(existing),
    input,
    dependencies,
  );
  if (categoryLabelId === undefined) delete participation.categoryLabelId;
  else participation.categoryLabelId = categoryLabelId;
  if (Object.keys(participation).length > 0) {
    await dependencies.participationRepository.updateMain(
      existing.id,
      participation,
    );
  }
  return dependencies.registrationRepository.update(existing.id, registration);
}

/**
 * A participant changing their own main category: it must be allowed as a main
 * one, must not be one they already hold as an additional one, and is refused
 * while additional participations depend on the current main category — only
 * the staff decide about those — and while the main participation has a
 * turn-in or scores (the same refusal as the staff edit, worded for them).
 */
async function guardOwnMainCategoryChange(
  existing: Registration,
  newCategoryId: string | null | undefined,
  dependencies: {
    categoryRepository: Pick<CategoryRepository, "get">;
    criterionRepository: Pick<CriterionRepository, "listByEventCategory">;
    scoreRepository: Pick<ScoreRepository, "getAll">;
  },
): Promise<void> {
  const currentCategoryId = mainParticipation(existing).categoryId;
  if (newCategoryId === undefined || newCategoryId === currentCategoryId) return;
  if (currentCategoryId) {
    await assertMainParticipationHasNoWork(
      existing,
      currentCategoryId,
      dependencies,
      MAIN_CATEGORY_HAS_WORK_FOR_PARTICIPANT,
    );
  }
  if (newCategoryId) {
    await assertMainCategoryIdAllowedFn(
      { categoryId: newCategoryId, currentCategoryId },
      dependencies,
    );
    assertNotHeldAsAdditional(existing, newCategoryId);
  }
  const affected = await participationsLeftWithoutRequirement(
    existing,
    { newMainCategoryId: newCategoryId, removedIds: new Set() },
    dependencies,
  );
  if (affected.length > 0) throw new MainCategoryChangeBlockedError();
}
