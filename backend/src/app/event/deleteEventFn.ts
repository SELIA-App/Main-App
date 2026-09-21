import {
  DomainError,
  type DeleteEventBody,
  type EventRepository,
} from "../../core";

export class EventDeletionNotFoundError extends DomainError {
  readonly status = 404 as const;

  constructor(message = "Състезанието не е намерено") {
    super(message);
  }
}

export class EventDeletionConfirmationError extends DomainError {
  readonly status = 400 as const;

  constructor(message: string) {
    super(message);
  }
}

interface Payload extends DeleteEventBody {
  id: string;
}

interface Dependencies {
  eventRepository: EventRepository;
}

export async function deleteEventFn(
  payload: Payload,
  dependencies: Dependencies,
): Promise<void> {
  const event = await dependencies.eventRepository.get(payload.id);
  if (!event) throw new EventDeletionNotFoundError();

  if (event.name !== payload.confirmationName) {
    throw new EventDeletionConfirmationError(
      "Името не съвпада със състезанието, което се изтрива",
    );
  }

  // The HTTP schema applies the same validation. Keeping this check in the
  // use-case protects any future non-HTTP caller as well.
  const reasonLength = payload.deletionReason.trim().length;
  if (reasonLength < 10 || reasonLength > 500) {
    throw new EventDeletionConfirmationError(
      "Причината за изтриване трябва да е между 10 и 500 символа",
    );
  }

  await dependencies.eventRepository.delete(payload.id);
}
