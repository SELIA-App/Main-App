import {
  DomainError,
  mainParticipation,
  type Category,
  type CategoryRepository,
  type ParticipantLogisticsRepository,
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
  isGroup: boolean;
  participantGroupId: string | null;
  /** The participant alone, or every active member of their group. */
  members: Registration[];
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

/** The active members of a Participant group, by code. */
export async function groupMembersOf(
  eventId: string,
  participantGroupId: string,
  deps: { registrationRepository: Pick<RegistrationRepository, "listByEvent"> },
): Promise<Registration[]> {
  return (await deps.registrationRepository.listByEvent(eventId))
    .filter(
      (r) =>
        mainParticipation(r).participantGroupId === participantGroupId &&
        isActive(r),
    )
    .sort((a, b) => a.code.localeCompare(b.code, "bg", { numeric: true }));
}

/**
 * The unit a registration is turned in and scored with. In a group category
 * a registration without a group throws {@link NoParticipantGroupError}.
 */
export async function scoringUnitOf(
  registration: Registration,
  deps: {
    categoryRepository: Pick<CategoryRepository, "get">;
    registrationRepository: Pick<RegistrationRepository, "listByEvent">;
  },
): Promise<ScoringUnit> {
  const main = mainParticipation(registration);
  const category = main.categoryId
    ? await deps.categoryRepository.get(main.categoryId)
    : null;
  if (!category?.isGroup) {
    return {
      category,
      isGroup: false,
      participantGroupId: null,
      members: [registration],
    };
  }
  if (!main.participantGroupId) throw new NoParticipantGroupError();
  const members = await groupMembersOf(
    registration.eventId,
    main.participantGroupId,
    deps,
  );
  return {
    category,
    isGroup: true,
    participantGroupId: main.participantGroupId,
    members: members.length > 0 ? members : [registration],
  };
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
