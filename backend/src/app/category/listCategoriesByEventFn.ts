import type { Category, CategoryRepository, EventRepository } from "../../core";

interface Payload {
  eventId: string;
}

interface Dependencies {
  eventRepository: EventRepository;
  categoryRepository: CategoryRepository;
}

/** Categories available for an event = the categories of the event's type. */
export async function listCategoriesByEventFn(
  payload: Payload,
  dependencies: Dependencies,
): Promise<Category[]> {
  const event = await dependencies.eventRepository.get(payload.eventId);
  if (!event?.eventTypeId) return [];
  return dependencies.categoryRepository.listByEventType(event.eventTypeId);
}
