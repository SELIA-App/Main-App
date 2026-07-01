import type { Registration, RegistrationRepository } from "../../core";

interface Payload {
  id: string;
}

interface Dependencies {
  registrationRepository: RegistrationRepository;
}

export async function getRegistrationFn(
  payload: Payload,
  dependencies: Dependencies,
): Promise<Registration | null> {
  return dependencies.registrationRepository.get(payload.id);
}
