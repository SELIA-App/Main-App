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

export function listParticipantGroupsFn(
  payload: { eventId: string; categoryId: string },
  { participantGroupRepository }: { participantGroupRepository: ParticipantGroupRepository },
): Promise<ParticipantGroup[]> {
  return participantGroupRepository.listByEventCategory(
    payload.eventId,
    payload.categoryId,
  );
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
