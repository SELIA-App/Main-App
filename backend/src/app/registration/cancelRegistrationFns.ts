import {
  DomainError,
  type EventRepository,
  type Registration,
  type RegistrationRepository,
} from "../../core";

export class RegistrationCancellationError extends DomainError {
  readonly status = 409 as const;

  constructor(message: string) {
    super(message);
  }
}

interface CancellationDependencies {
  registrationRepository: RegistrationRepository;
}

export async function cancelMyRegistrationFn(
  payload: {
    subject: string;
    eventId: string;
    reason: string;
    now?: Date;
  },
  dependencies: CancellationDependencies & {
    eventRepository: EventRepository;
  },
): Promise<Registration | null> {
  const registration =
    await dependencies.registrationRepository.findBySubjectAndEvent(
      payload.subject,
      payload.eventId,
    );
  if (!registration) return null;

  const event = await dependencies.eventRepository.get(payload.eventId);
  const now = payload.now ?? new Date();
  if (
    !event ||
    event.status !== "open" ||
    (event.registrationOpensAt && now < event.registrationOpensAt) ||
    (event.registrationClosesAt && now > event.registrationClosesAt)
  ) {
    throw new RegistrationCancellationError(
      "Регистрацията вече не може да бъде отказана",
    );
  }

  return dependencies.registrationRepository.update(registration.id, {
    status: "cancelled_by_participant",
    cancellationReason: payload.reason,
    cancelledAt: now,
    cancelledBySubject: payload.subject,
  });
}

export async function cancelRegistrationFn(
  payload: {
    id: string;
    actorSubject: string;
    reason?: string;
    now?: Date;
  },
  dependencies: CancellationDependencies,
): Promise<Registration | null> {
  const registration = await dependencies.registrationRepository.get(
    payload.id,
  );
  if (!registration) return null;
  if (
    registration.status === "cancelled_by_participant" ||
    registration.status === "cancelled_by_admin"
  ) {
    throw new RegistrationCancellationError(
      "Отказана регистрация не може да бъде отказана отново или възстановена",
    );
  }

  const now = payload.now ?? new Date();
  return dependencies.registrationRepository.update(registration.id, {
    status: "cancelled_by_admin",
    cancellationReason: payload.reason ?? null,
    cancelledAt: now,
    cancelledBySubject: payload.actorSubject,
  });
}
