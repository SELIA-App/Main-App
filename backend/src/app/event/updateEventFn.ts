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
  // keeping it unique across other events.
  const patch: Partial<Event> = { ...payload.input };
  if (payload.input.name) {
    patch.slug = await uniqueSlug(slugify(payload.input.name), async (candidate) => {
      const clash = await eventRepository.findBySlug(candidate);
      return clash !== null && clash.id !== payload.id;
    });
  }

  return eventRepository.update(payload.id, patch);
}
