import {
  type Event,
  type EventRepository,
  type UpdateEventInput,
} from "../../core";
import { EventSlugTakenError } from "./createEventFn";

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

  // The slug changes only when the admin sends one (renaming leaves it alone)
  // and must stay unique across other events. Event type is immutable once created.
  const { eventTypeId: _, ...allowedInput } = payload.input as UpdateEventInput & {
    eventTypeId?: unknown;
  };
  const patch: Partial<Event> = { ...allowedInput };
  if (allowedInput.slug) {
    const clash = await eventRepository.findBySlug(allowedInput.slug);
    if (clash && clash.id !== payload.id) {
      throw new EventSlugTakenError(allowedInput.slug);
    }
  }

  return eventRepository.update(payload.id, patch);
}
