import {
  DomainError,
  mainParticipation,
  participationIn,
  type Category,
  type CategoryRepository,
  type ParticipantLogisticsRepository,
  type Participation,
  type Registration,
  type RegistrationRepository,
} from "../../core";
import { NotComingLockedError } from "../accommodation/logisticsFns";

/**
 * What is turned in and scored as one: a participant, or in a group category
 * their whole Participant group (ADR 0013).
 */
export interface ScoringUnit {
  category: Category | null;
  /** The category the unit is looked at in; null for a main participation without one. */
  categoryId: string | null;
  isGroup: boolean;
  participantGroupId: string | null;
  /** The participant alone, or every active member of their group. */
  members: Registration[];
}

/** The registration does not take part in the category asked for. */
export class NotInCategoryError extends DomainError {
  readonly status = 409 as const;
  constructor(message = "Участникът не участва в тази категория.") {
    super(message);
  }
}

/** In a group category, no one is turned in or scored without a group. */
export class NoParticipantGroupError extends DomainError {
  readonly status = 409 as const;
  constructor(
    message = "Участникът няма група. В групова категория се предава и оценява само цялата група.",
  ) {
    super(message);
  }
}

/** A group's turn-in cannot be cleared once it has scores. */
export class GroupScoredError extends DomainError {
  readonly status = 409 as const;
  constructor(
    message = "Групата вече има оценки, затова предаването ѝ не може да се махне.",
  ) {
    super(message);
  }
}

/** {@link NotComingLockedError}'s message for a group with such a member. */
export const GROUP_NOT_COMING_MESSAGE =
  "Член на групата е отбелязан „Няма да дойде“: махнете го от групата или махнете отбелязването, за да може групата да предава и да се оценява.";

/** Only confirmed or waitlisted registrations count; cancelled and substituted ones do not. */
export const isActive = (registration: Registration) =>
  registration.status === "confirmed" || registration.status === "waitlisted";

/**
 * The active members of a Participant group of this category, by code: those
 * whose participation in the category has the group.
 */
export async function groupMembersOf(
  eventId: string,
  categoryId: string,
  participantGroupId: string,
  deps: { registrationRepository: Pick<RegistrationRepository, "listByEvent"> },
): Promise<Registration[]> {
  return (await deps.registrationRepository.listByEvent(eventId))
    .filter(
      (r) =>
        participationIn(r, categoryId)?.participantGroupId ===
          participantGroupId && isActive(r),
    )
    .sort((a, b) => a.code.localeCompare(b.code, "bg", { numeric: true }));
}

/**
 * The unit a registration is turned in and scored with, looked at through its
 * participation in `categoryId` (null: the main participation of someone with
 * no category). In a group category a participation without a group throws
 * {@link NoParticipantGroupError}; a category the person does not take part in
 * throws {@link NotInCategoryError}.
 */
export async function scoringUnitOf(
  registration: Registration,
  categoryId: string | null,
  deps: {
    categoryRepository: Pick<CategoryRepository, "get">;
    registrationRepository: Pick<RegistrationRepository, "listByEvent">;
  },
): Promise<ScoringUnit> {
  const participation = categoryId
    ? participationIn(registration, categoryId)
    : mainParticipation(registration);
  if (!participation) throw new NotInCategoryError();
  const category = categoryId
    ? await deps.categoryRepository.get(categoryId)
    : null;
  if (!category?.isGroup) {
    return {
      category,
      categoryId,
      isGroup: false,
      participantGroupId: null,
      members: [registration],
    };
  }
  if (!participation.participantGroupId) throw new NoParticipantGroupError();
  const members = await groupMembersOf(
    registration.eventId,
    category.id,
    participation.participantGroupId,
    deps,
  );
  return {
    category,
    categoryId,
    isGroup: true,
    participantGroupId: participation.participantGroupId,
    members: members.length > 0 ? members : [registration],
  };
}

/** The participation each member of the unit has in the unit's category. */
export function unitParticipations(
  unit: Pick<ScoringUnit, "categoryId" | "members">,
): Participation[] {
  return unit.members.map(
    (member) =>
      (unit.categoryId
        ? participationIn(member, unit.categoryId)
        : mainParticipation(member)) ?? mainParticipation(member),
  );
}

/**
 * Refuses a turn-in or score write while the participant, or any member of
 * their group, is marked „Няма да дойде“ (409).
 */
export async function assertUnitAttendance(
  unit: Pick<ScoringUnit, "isGroup" | "members">,
  message: string,
  deps: {
    participantLogisticsRepository: Pick<
      ParticipantLogisticsRepository,
      "findByRegistration"
    >;
  },
): Promise<void> {
  for (const member of unit.members) {
    const state =
      await deps.participantLogisticsRepository.findByRegistration(member.id);
    if (state?.willAttend === false) {
      throw new NotComingLockedError(
        unit.isGroup ? GROUP_NOT_COMING_MESSAGE : message,
      );
    }
  }
}
