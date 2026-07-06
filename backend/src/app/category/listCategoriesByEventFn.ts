import type { Category, CategoryRepository, EventRepository } from "../../core";

interface Payload {
  eventId: string;
}

interface Dependencies {
  eventRepository: EventRepository;
  categoryRepository: CategoryRepository;
}

/**
 * Categories available for an event. If the event has its own (customized)
 * categories, those win; otherwise it falls back to its type's default
 * templates. This is what the register flow and read views consume.
 */
export async function listCategoriesByEventFn(
  payload: Payload,
  dependencies: Dependencies,
): Promise<Category[]> {
  const { eventRepository, categoryRepository } = dependencies;
  const event = await eventRepository.get(payload.eventId);
  if (!event) return [];

  const own = await categoryRepository.listByEvent(payload.eventId);
  if (own.length > 0) return own;

  if (!event.eventTypeId) return [];
  return categoryRepository.listByEventType(event.eventTypeId);
}
