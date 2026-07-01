import type { Event, EventRepository, UpdateEventInput } from "../../core";

interface Payload {
  id: string;
  input: UpdateEventInput;
}

interface Dependencies {
  eventRepository: EventRepository;
}

export async function updateEventFn(
  payload: Payload,
  dependencies: Dependencies,
): Promise<Event | null> {
  return dependencies.eventRepository.update(payload.id, payload.input);
}
