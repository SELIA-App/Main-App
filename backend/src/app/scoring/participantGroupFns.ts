import type {
  CreateParticipantGroupInput,
  ParticipantGroup,
  ParticipantGroupRepository,
  Registration,
  RegistrationRepository,
} from "../../core";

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

export function deleteParticipantGroupFn(
  payload: { id: string },
  { participantGroupRepository }: { participantGroupRepository: ParticipantGroupRepository },
): Promise<void> {
  return participantGroupRepository.delete(payload.id);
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
