import {
  DomainError,
  participationIn,
  mainParticipation,
  type ParticipationRepository,
  type Registration,
  type RegistrationRepository,
  type SetCertificate,
} from "../../core";
import { CancelledRegistrationImmutableError } from "./updateRegistrationFn";

interface Dependencies {
  registrationRepository: Pick<RegistrationRepository, "get">;
  participationRepository: Pick<ParticipationRepository, "update">;
}

/** The person has no participation in the category whose certificate is marked. */
export class CertificateParticipationNotFoundError extends DomainError {
  readonly status = 409 as const;
  constructor(message = "Участникът не участва в тази категория") {
    super(message);
  }
}

/**
 * Set a participation's certificate: not written, written, or written by hand.
 * Without `categoryId` it is the
 * main participation (a non-student's certificate for taking part); with one,
 * the participation in that category. Returns the registration as it is after
 * the write, or null when it does not exist.
 */
export async function setRegistrationCertificateFn(
  id: string,
  input: SetCertificate,
  dependencies: Dependencies,
): Promise<Registration | null> {
  const registration = await dependencies.registrationRepository.get(id);
  if (!registration) return null;
  if (
    registration.status === "cancelled_by_participant" ||
    registration.status === "cancelled_by_admin"
  ) {
    throw new CancelledRegistrationImmutableError();
  }
  const participation = input.categoryId
    ? participationIn(registration, input.categoryId)
    : mainParticipation(registration);
  if (!participation) throw new CertificateParticipationNotFoundError();
  const fields = { certificateStatus: input.certificateStatus };
  await dependencies.participationRepository.update(participation.id, fields);
  return {
    ...registration,
    participations: registration.participations.map((p) =>
      p.id === participation.id
        ? { ...p, ...fields }
        : p,
    ),
  };
}
