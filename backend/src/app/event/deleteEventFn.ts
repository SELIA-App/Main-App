import type { EventRepository } from "../../core";

interface Payload {
  id: string;
}

interface Dependencies {
  eventRepository: EventRepository;
}

export async function deleteEventFn(
  payload: Payload,
  dependencies: Dependencies,
): Promise<void> {
  await dependencies.eventRepository.delete(payload.id);
}
