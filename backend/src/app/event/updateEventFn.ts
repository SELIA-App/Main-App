import {
  DomainError,
  type Event,
  type EventRepository,
  type PhaseRepository,
  type UpdateEventInput,
} from "../../core";
import { EventSlugTakenError } from "./createEventFn";

export class CurrentScoringPhaseInvalidError extends DomainError {
  readonly status = 400 as const;

  constructor() {
    super("Избраният етап не принадлежи на това състезание");
  }
}

interface Payload {
  id: string;
  input: UpdateEventInput;
}

interface Dependencies {
  eventRepository: EventRepository;
  phaseRepository: PhaseRepository;
}

export async function updateEventFn(
  payload: Payload,
  dependencies: Dependencies,
): Promise<Event | null> {
  const { eventRepository, phaseRepository } = dependencies;

  // The slug changes only when the admin sends one (renaming leaves it alone)
  // and must stay unique across other events. Event type is immutable once created.
  const { eventTypeId: _, ...allowedInput } = payload.input as UpdateEventInput & {
    eventTypeId?: unknown;
  };
  const patch: Partial<Event> = { ...allowedInput };
  if (allowedInput.slug) {
    const clash = await eventRepository.findBySlug(allowedInput.slug);
    if (clash && clash.id !== payload.id) {
      throw new EventSlugTakenError(allowedInput.slug);
    }
  }

  if (allowedInput.currentPhaseId) {
    const phase = await phaseRepository.get(allowedInput.currentPhaseId);
    if (!phase || phase.eventId !== payload.id) {
      throw new CurrentScoringPhaseInvalidError();
    }
  }

  return eventRepository.update(payload.id, patch);
}
