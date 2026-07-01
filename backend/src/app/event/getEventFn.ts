import type { Event, EventRepository } from "../../core";

interface Payload {
  id: string;
}

interface Dependencies {
  eventRepository: EventRepository;
}

export async function getEventFn(
  payload: Payload,
  dependencies: Dependencies,
): Promise<Event | null> {
  return dependencies.eventRepository.get(payload.id);
}
