import type {
  ParticipationRepository,
  Registration,
  RegistrationRepository,
  SetCertificate,
} from "../../core";
import { CancelledRegistrationImmutableError } from "./updateRegistrationFn";

interface Dependencies {
  registrationRepository: RegistrationRepository;
  participationRepository: Pick<ParticipationRepository, "updateMain">;
}

/** Set the written and/or handwritten certificate flag of a registration. */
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
  // The written flag belongs to the main participation, the handwritten one to
  // the registration. Run in a unit of work when both are set.
  const { certificateWritten, ...registrationFields } = input;
  if (certificateWritten !== undefined) {
    await dependencies.participationRepository.updateMain(id, {
      certificateWritten,
    });
  }
  return dependencies.registrationRepository.update(id, registrationFields);
}
