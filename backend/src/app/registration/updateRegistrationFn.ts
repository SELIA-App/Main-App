import type {
  BusAssignmentRepository,
  ParticipationRepository,
  Registration,
  RegistrationRepository,
  RoomAssignmentRepository,
  TransportOptionGroupRepository,
  SetRegistrationStatus,
  UpdateRegistration,
} from "../../core";
import { DomainError, splitMainParticipationFields } from "../../core";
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
  participationRepository: Pick<ParticipationRepository, "updateMain">;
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
  const input = await withCheckedTransportOptions(
    existing,
    payload.input,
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
  if (Object.keys(participation).length > 0) {
    await dependencies.participationRepository.updateMain(
      payload.id,
      participation,
    );
  }
  return dependencies.registrationRepository.update(payload.id, registration);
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
