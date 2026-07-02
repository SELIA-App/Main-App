import type {
  Registration,
  RegistrationRepository,
  UpdateMyRegistration,
} from "../../core";

interface Dependencies {
  registrationRepository: RegistrationRepository;
}

/** The caller's own registration for an event, or null. */
export async function getMyRegistrationFn(
  payload: { subject: string; eventId: string },
  dependencies: Dependencies,
): Promise<Registration | null> {
  return dependencies.registrationRepository.findBySubjectAndEvent(
    payload.subject,
    payload.eventId,
  );
}

/** Edit the caller's own enrollment. Returns null if they have no registration. */
export async function updateMyRegistrationFn(
  payload: { subject: string; eventId: string; input: UpdateMyRegistration },
  dependencies: Dependencies,
): Promise<Registration | null> {
  const existing =
    await dependencies.registrationRepository.findBySubjectAndEvent(
      payload.subject,
      payload.eventId,
    );
  if (!existing) return null;
  return dependencies.registrationRepository.update(existing.id, payload.input);
}

/** Cancel (hard-delete) the caller's own registration so they can re-register. */
export async function cancelMyRegistrationFn(
  payload: { subject: string; eventId: string },
  dependencies: Dependencies,
): Promise<boolean> {
  const existing =
    await dependencies.registrationRepository.findBySubjectAndEvent(
      payload.subject,
      payload.eventId,
    );
  if (!existing) return false;
  await dependencies.registrationRepository.delete(existing.id);
  return true;
}
