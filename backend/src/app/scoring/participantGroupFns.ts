import {
  DomainError,
  type CreateParticipantGroupInput,
  type ParticipantGroup,
  type ParticipantGroupRepository,
  type Registration,
  type RegistrationRepository,
} from "../../core";

export class GroupHasMembersError extends DomainError {
  readonly status = 409 as const;

  constructor(
    message = "Групата има регистрирани участници и не може да бъде изтрита",
  ) {
    super(message);
  }
}

/** A group with the registrations that belong to it. */
export type ParticipantGroupWithMembers = ParticipantGroup & {
  registrationIds: string[];
};

/**
 * The category's groups, each with its members' registration ids — the
 * participant list's Admin group (the only other place membership shows) is
 * `events:admin` only, so the coordinator reads membership from here.
 */
export async function listParticipantGroupsFn(
  payload: { eventId: string; categoryId: string },
  {
    participantGroupRepository,
    registrationRepository,
  }: {
    participantGroupRepository: ParticipantGroupRepository;
    registrationRepository: RegistrationRepository;
  },
): Promise<ParticipantGroupWithMembers[]> {
  const groups = await participantGroupRepository.listByEventCategory(
    payload.eventId,
    payload.categoryId,
  );
  const registrations = await registrationRepository.listByEvent(
    payload.eventId,
  );
  return groups.map((group) => ({
    ...group,
    registrationIds: registrations
      .filter((r) => r.participantGroupId === group.id)
      .map((r) => r.id),
  }));
}

export function createParticipantGroupFn(
  input: CreateParticipantGroupInput,
  { participantGroupRepository }: { participantGroupRepository: ParticipantGroupRepository },
): Promise<ParticipantGroup> {
  return participantGroupRepository.create(input);
}

export async function deleteParticipantGroupFn(
  payload: { id: string },
  {
    participantGroupRepository,
    registrationRepository,
  }: {
    participantGroupRepository: ParticipantGroupRepository;
    registrationRepository: RegistrationRepository;
  },
): Promise<void> {
  const members = await registrationRepository.getAll({
    constraints: [{ field: "participantGroupId", operator: "eq", value: payload.id }],
  });
  if (members.length > 0) {
    throw new GroupHasMembersError();
  }
  await participantGroupRepository.delete(payload.id);
}

/** Set (or clear, with null) a registration's group membership. */
export function assignRegistrationToGroupFn(
  payload: { registrationId: string; participantGroupId: string | null },
  { registrationRepository }: { registrationRepository: RegistrationRepository },
): Promise<Registration | null> {
  return registrationRepository.update(payload.registrationId, {
    participantGroupId: payload.participantGroupId,
  });
}
