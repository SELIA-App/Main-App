import type { CreateEventInput, Event, EventRepository } from "../../core";

interface Dependencies {
  eventRepository: EventRepository;
}

export async function createEventFn(
  payload: CreateEventInput,
  dependencies: Dependencies,
): Promise<Event> {
  return dependencies.eventRepository.create(payload);
}
