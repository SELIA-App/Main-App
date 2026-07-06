import type { Event, EventRepository, UpdateEventInput } from "../../core";
import { EventSlugConflictError } from "./createEventFn";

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
  // Reject renaming onto another event's slug with a clear 409 rather than a
  // raw unique-constraint 500.
  if (payload.input.slug) {
    const clash = await dependencies.eventRepository.findBySlug(
      payload.input.slug,
    );
    if (clash && clash.id !== payload.id) {
      throw new EventSlugConflictError();
    }
  }
  return dependencies.eventRepository.update(payload.id, payload.input);
}
