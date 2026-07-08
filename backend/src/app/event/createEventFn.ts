import {
  DomainError,
  type CreateEventBody,
  type Event,
  type EventRepository,
  type EventTypeRepository,
} from "../../core";
import { slugify, uniqueSlug } from "../../utils/slug";

export class EventTypeNotFoundError extends DomainError {
  readonly status = 400 as const;
  constructor(message = "The selected event type does not exist") {
    super(message);
  }
}

interface Dependencies {
  eventRepository: EventRepository;
  eventTypeRepository: EventTypeRepository;
}

/**
 * Creates an event. The slug is generated from the name (unique across events),
 * so callers never supply it. An unknown event type is rejected with 400 rather
 * than surfacing as a foreign-key 500.
 */
export async function createEventFn(
  payload: CreateEventBody,
  dependencies: Dependencies,
): Promise<Event> {
  const { eventRepository, eventTypeRepository } = dependencies;

  if (payload.eventTypeId) {
    const type = await eventTypeRepository.get(payload.eventTypeId);
    if (!type) {
      throw new EventTypeNotFoundError();
    }
  }

  const slug = await uniqueSlug(
    slugify(payload.name),
    async (candidate) => (await eventRepository.findBySlug(candidate)) !== null,
  );

  return eventRepository.create({ ...payload, slug });
}
