import type {
  CreateEventTypeInput,
  EventType,
  EventTypeRepository,
  UpdateEventTypeInput,
} from "../../core";

interface Dependencies {
  eventTypeRepository: EventTypeRepository;
}

export function listEventTypesFn(
  dependencies: Dependencies,
): Promise<EventType[]> {
  return dependencies.eventTypeRepository.getAll({
    orderBy: { field: "name", direction: "asc" },
  });
}

export function createEventTypeFn(
  input: CreateEventTypeInput,
  dependencies: Dependencies,
): Promise<EventType> {
  return dependencies.eventTypeRepository.create(input);
}

export function updateEventTypeFn(
  payload: { id: string; input: UpdateEventTypeInput },
  dependencies: Dependencies,
): Promise<EventType | null> {
  return dependencies.eventTypeRepository.update(payload.id, payload.input);
}

export async function deleteEventTypeFn(
  payload: { id: string },
  dependencies: Dependencies,
): Promise<void> {
  await dependencies.eventTypeRepository.delete(payload.id);
}
