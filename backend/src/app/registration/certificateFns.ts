import type {
  Registration,
  RegistrationRepository,
  SetCertificate,
} from "../../core";
import { CancelledRegistrationImmutableError } from "./updateRegistrationFn";

interface Dependencies {
  registrationRepository: RegistrationRepository;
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
  return dependencies.registrationRepository.update(id, input);
}
