import type { Registration, RegistrationRepository } from "../../core";

interface Payload {
  eventId: string;
}

interface Dependencies {
  registrationRepository: RegistrationRepository;
}

export async function listRegistrationsByEventFn(
  payload: Payload,
  dependencies: Dependencies,
): Promise<Registration[]> {
  return dependencies.registrationRepository.listByEvent(payload.eventId);
}
