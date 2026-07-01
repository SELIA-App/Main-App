import type { Event, EventRepository } from "../../core";

interface Dependencies {
  eventRepository: EventRepository;
}

/** Public catalog: only events that are open for registration. */
export async function listOpenEventsFn(
  dependencies: Dependencies,
): Promise<Event[]> {
  return dependencies.eventRepository.getAll({
    constraints: [{ field: "status", operator: "eq", value: "open" }],
    orderBy: { field: "createdAt", direction: "desc" },
  });
}
