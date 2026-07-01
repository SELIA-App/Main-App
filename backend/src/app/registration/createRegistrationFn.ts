import type {
  Registration,
  RegistrationForm,
  RegistrationRepository,
} from "../../core";

export class RegistrationConflictError extends Error {
  constructor(message = "Participant already registered for this event") {
    super(message);
    this.name = "RegistrationConflictError";
  }
}

interface Payload {
  subject: string;
  eventId: string;
  form: RegistrationForm;
}

interface Dependencies {
  registrationRepository: RegistrationRepository;
}

/**
 * Self-registration: enrolls the authenticated participant (subject) into an
 * event. Rejects a duplicate enrollment for the same subject/event.
 */
export async function createRegistrationFn(
  payload: Payload,
  dependencies: Dependencies,
): Promise<Registration> {
  const { subject, eventId, form } = payload;
  const { registrationRepository } = dependencies;

  const existing = await registrationRepository.findBySubjectAndEvent(
    subject,
    eventId,
  );
  if (existing) {
    throw new RegistrationConflictError();
  }

  return registrationRepository.create({
    ...form,
    logtoSubject: subject,
    eventId,
  });
}
