import type {
  Registration,
  RegistrationRepository,
  UpdateRegistration,
} from "../../core";

interface Payload {
  id: string;
  input: UpdateRegistration;
}

interface Dependencies {
  registrationRepository: RegistrationRepository;
}

/** Admin edit of a registration (status, attendance, enrollment fields). */
export async function updateRegistrationFn(
  payload: Payload,
  dependencies: Dependencies,
): Promise<Registration | null> {
  return dependencies.registrationRepository.update(payload.id, payload.input);
}
