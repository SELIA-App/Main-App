import type { Registration, RegistrationRepository } from "../../core";
import { CancelledRegistrationImmutableError } from "./updateRegistrationFn";

interface Dependencies {
  registrationRepository: RegistrationRepository;
}

/** Set or clear the server-timestamped work-submission marker. */
export async function setRegistrationTurnedInFn(
  id: string,
  turnedIn: boolean,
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
  return dependencies.registrationRepository.update(id, {
    turnedInAt: turnedIn ? new Date() : null,
  });
}
