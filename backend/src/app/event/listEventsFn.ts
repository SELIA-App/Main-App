import type { Event, EventRepository } from "../../core";

interface Dependencies {
  eventRepository: EventRepository;
}

export async function listEventsFn(
  dependencies: Dependencies,
): Promise<Event[]> {
  return dependencies.eventRepository.getAll();
}
