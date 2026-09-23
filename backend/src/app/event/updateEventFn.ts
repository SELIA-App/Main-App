import type { Event, EventRepository, UpdateEventInput } from "../../core";
import { slugify, uniqueSlug } from "../../utils/slug";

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
  const { eventRepository } = dependencies;

  // Slugs aren't user-editable: regenerate from the name when it changes,
  // keeping it unique across other events. Event type is immutable once created.
  const { eventTypeId: _, ...allowedInput } = payload.input as UpdateEventInput & {
    eventTypeId?: unknown;
  };
  const patch: Partial<Event> = { ...allowedInput };
  if (allowedInput.name) {
    patch.slug = await uniqueSlug(slugify(allowedInput.name), async (candidate) => {
      const clash = await eventRepository.findBySlug(candidate);
      return clash !== null && clash.id !== payload.id;
    });
  }

  return eventRepository.update(payload.id, patch);
}
