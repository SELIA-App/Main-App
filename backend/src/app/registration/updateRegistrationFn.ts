import type {
  BusAssignmentRepository,
  CategoryLabelRepository,
  CategoryRepository,
  CriterionRepository,
  ParticipationRepository,
  Registration,
  RegistrationRepository,
  RoomAssignmentRepository,
  ScoreRepository,
  TransportOptionGroupRepository,
  SetRegistrationStatus,
  UpdateRegistration,
} from "../../core";
import {
  DomainError,
  mainParticipation,
  splitMainParticipationFields,
} from "../../core";
import { resolveMainLabelChangeFn } from "../category/categoryLabelRule";
import {
  assertMainCategoryFitsRole,
  assertMainCategoryIdAllowedFn,
} from "../category/mainCategoryRule";
import {
  assertNotHeldAsAdditional,
  MainCategoryChangeAffectsParticipationsError,
  MainCategoryHasWorkError,
  mainCategoryChangeIssues,
  participationsLeftWithoutRequirement,
} from "../participation/mainCategoryChange";
import {
  deleteAdditionalParticipations,
  ParticipationNotFoundError,
} from "../participation/participationFns";
import { withCheckedTransportOptions } from "./myRegistrationFns";

export class CancelledRegistrationImmutableError extends DomainError {
  readonly status = 409 as const;

  constructor() {
    super("Отказана регистрация не може да бъде редактирана или възстановена");
  }
}

interface Payload {
  id: string;
  input: UpdateRegistration;
}

interface Dependencies {
  registrationRepository: RegistrationRepository;
  participationRepository: Pick<
    ParticipationRepository,
    "updateMain" | "delete"
  >;
  categoryRepository: Pick<CategoryRepository, "get">;
  categoryLabelRepository: Pick<CategoryLabelRepository, "listByCategory">;
  criterionRepository: Pick<CriterionRepository, "listByEventCategory">;
  scoreRepository: Pick<ScoreRepository, "getAll" | "delete">;
  transportOptionGroupRepository: TransportOptionGroupRepository;
  busAssignmentRepository: BusAssignmentRepository;
  roomAssignmentRepository: RoomAssignmentRepository;
}

/**
 * Staff edit of a registration (enrollment fields). Transport
 * answers are re-validated against the event's options when touched, but staff
 * may leave required questions unanswered (they're fixing data, not registering).
 * Switching to personal transport takes the participant off their coach, and
 * switching to own accommodation takes them out of their room; run inside a
 * unit of work so that and the edit commit together.
 */
export async function updateRegistrationFn(
  payload: Payload,
  dependencies: Dependencies,
): Promise<Registration | null> {
  const existing = await dependencies.registrationRepository.get(payload.id);
  if (!existing) return null;
  if (
    existing.status === "cancelled_by_participant" ||
    existing.status === "cancelled_by_admin"
  ) {
    throw new CancelledRegistrationImmutableError();
  }
  const { removeParticipationIds = [], ...enrollment } = payload.input;
  assertMainCategoryFitsRole(
    {
      participationRole: enrollment.participationRole ?? existing.participationRole,
      categoryId:
        enrollment.categoryId !== undefined
          ? enrollment.categoryId
          : mainParticipation(existing).categoryId,
    },
    {
      participationRole: existing.participationRole,
      categoryId: mainParticipation(existing).categoryId,
    },
  );
  const removed = await participationsToRemove(existing, removeParticipationIds);
  await guardMainCategoryChange(
    existing,
    enrollment.categoryId,
    removed,
    dependencies,
  );
  // Null/undefined: the edit touches neither the category nor the label.
  const categoryLabelId = await resolveMainLabelChangeFn(
    mainParticipation(existing),
    enrollment,
    dependencies,
  );
  const input = await withCheckedTransportOptions(
    existing,
    enrollment,
    dependencies,
    { enforceRequired: false },
  );
  if (input.transportationType === "personal") {
    await dependencies.busAssignmentRepository.deleteByRegistrations([
      payload.id,
    ]);
  }
  if (input.accommodationType === "personal") {
    await dependencies.roomAssignmentRepository.deleteByRegistrations([
      payload.id,
    ]);
  }
  const { registration, participation } = splitMainParticipationFields(input);
  if (categoryLabelId === undefined) delete participation.categoryLabelId;
  else participation.categoryLabelId = categoryLabelId;
  // Removing a participation also takes the person's scores in its category.
  await deleteAdditionalParticipations(existing, removed, dependencies);
  if (Object.keys(participation).length > 0) {
    await dependencies.participationRepository.updateMain(
      payload.id,
      participation,
    );
  }
  return dependencies.registrationRepository.update(payload.id, registration);
}

/** The additional participations the edit asks to remove; each must be one of this person's. */
async function participationsToRemove(
  registration: Registration,
  ids: string[],
) {
  return [...new Set(ids)].map((id) => {
    const participation = registration.participations.find((p) => p.id === id);
    if (!participation) throw new ParticipationNotFoundError();
    return participation;
  });
}

/**
 * A changed main category must be allowed as a main one, must not duplicate an
 * additional participation, and must not leave additional participations
 * without the category they require unless the caller listed them for removal
 * (409 with all of the person's participations otherwise). It is also refused
 * (409) while the main participation has a turn-in or scores, which would
 * stay behind on the old category's criteria.
 */
async function guardMainCategoryChange(
  existing: Registration,
  newCategoryId: string | null | undefined,
  removed: Registration["participations"],
  dependencies: Pick<
    Dependencies,
    "categoryRepository" | "criterionRepository" | "scoreRepository"
  >,
): Promise<void> {
  const currentCategoryId = mainParticipation(existing).categoryId;
  const mainChanges =
    newCategoryId !== undefined && newCategoryId !== currentCategoryId;
  if (!mainChanges && removed.length === 0) return;
  if (mainChanges && currentCategoryId) {
    await assertMainParticipationHasNoWork(
      existing,
      currentCategoryId,
      dependencies,
    );
  }
  if (mainChanges && newCategoryId) {
    await assertMainCategoryIdAllowedFn(
      { categoryId: newCategoryId, currentCategoryId },
      dependencies,
    );
    assertNotHeldAsAdditional(existing, newCategoryId);
  }
  const unaddressed = await participationsLeftWithoutRequirement(
    existing,
    {
      newMainCategoryId: mainChanges
        ? (newCategoryId ?? null)
        : currentCategoryId,
      removedIds: new Set(removed.map((p) => p.id)),
    },
    dependencies,
  );
  if (unaddressed.length > 0) {
    throw new MainCategoryChangeAffectsParticipationsError(
      await mainCategoryChangeIssues(existing, unaddressed, dependencies),
    );
  }
}

/** Refuses leaving a main category whose participation is turned in or scored. */
async function assertMainParticipationHasNoWork(
  existing: Registration,
  currentCategoryId: string,
  dependencies: Pick<Dependencies, "criterionRepository" | "scoreRepository">,
): Promise<void> {
  if (mainParticipation(existing).turnedInAt !== null) {
    throw new MainCategoryHasWorkError();
  }
  const criteria = await dependencies.criterionRepository.listByEventCategory(
    existing.eventId,
    currentCategoryId,
  );
  if (criteria.length === 0) return;
  const scores = await dependencies.scoreRepository.getAll({
    constraints: [
      { field: "registrationId", operator: "eq", value: existing.id },
      {
        field: "criterionId",
        operator: "in",
        value: criteria.map((criterion) => criterion.id),
      },
    ],
  });
  if (scores.length > 0) throw new MainCategoryHasWorkError();
}

interface StatusPayload {
  id: string;
  input: SetRegistrationStatus;
}

/** Confirm or waitlist a registration; cancelled ones stay cancelled. */
export async function setRegistrationStatusFn(
  payload: StatusPayload,
  dependencies: { registrationRepository: RegistrationRepository },
): Promise<Registration | null> {
  const existing = await dependencies.registrationRepository.get(payload.id);
  if (!existing) return null;
  if (
    existing.status === "cancelled_by_participant" ||
    existing.status === "cancelled_by_admin"
  ) {
    throw new CancelledRegistrationImmutableError();
  }
  return dependencies.registrationRepository.update(payload.id, {
    status: payload.input.status,
  });
}
