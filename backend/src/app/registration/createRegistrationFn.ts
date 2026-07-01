import type {
  EventRepository,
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

export class EventNotFoundError extends Error {
  constructor(message = "Event not found") {
    super(message);
    this.name = "EventNotFoundError";
  }
}

export class RegistrationClosedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RegistrationClosedError";
  }
}

interface Payload {
  subject: string;
  eventId: string;
  form: RegistrationForm;
  now?: Date;
}

interface Dependencies {
  registrationRepository: RegistrationRepository;
  eventRepository: EventRepository;
}

/**
 * Self-registration: enrolls the authenticated participant (subject) into an
 * event. Rejects unknown events, events not open for registration (by status or
 * outside the registration window), and duplicate enrollments.
 */
export async function createRegistrationFn(
  payload: Payload,
  dependencies: Dependencies,
): Promise<Registration> {
  const { subject, eventId, form, now = new Date() } = payload;
  const { registrationRepository, eventRepository } = dependencies;

  const event = await eventRepository.get(eventId);
  if (!event) {
    throw new EventNotFoundError();
  }
  if (event.status !== "open") {
    throw new RegistrationClosedError("Registration is not open for this event");
  }
  if (event.registrationOpensAt && now < event.registrationOpensAt) {
    throw new RegistrationClosedError("Registration has not opened yet");
  }
  if (event.registrationClosesAt && now > event.registrationClosesAt) {
    throw new RegistrationClosedError("Registration has closed");
  }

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
