import type {
  CreateEventInput,
  Event,
  EventRepository,
  EventTypeRepository,
} from "../../core";

export class EventSlugConflictError extends Error {
  constructor(message = "An event with this slug already exists") {
    super(message);
    this.name = "EventSlugConflictError";
  }
}

export class EventTypeNotFoundError extends Error {
  constructor(message = "The selected event type does not exist") {
    super(message);
    this.name = "EventTypeNotFoundError";
  }
}

interface Dependencies {
  eventRepository: EventRepository;
  eventTypeRepository: EventTypeRepository;
}

/**
 * Creates an event, rejecting a duplicate slug (409) or an unknown event type
 * (400) with clear errors instead of letting the DB constraint surface as a 500.
 */
export async function createEventFn(
  payload: CreateEventInput,
  dependencies: Dependencies,
): Promise<Event> {
  const { eventRepository, eventTypeRepository } = dependencies;

  const existing = await eventRepository.findBySlug(payload.slug);
  if (existing) {
    throw new EventSlugConflictError();
  }

  if (payload.eventTypeId) {
    const type = await eventTypeRepository.get(payload.eventTypeId);
    if (!type) {
      throw new EventTypeNotFoundError();
    }
  }

  return eventRepository.create(payload);
}
