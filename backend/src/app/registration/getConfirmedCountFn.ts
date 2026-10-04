import type { EventRepository, RegistrationRepository } from "../../core";
import { EventStatisticsNotFoundError } from "./getEventStatisticsFn";

interface Payload {
  /** Event UUID or slug. */
  idOrSlug: string;
}

interface Dependencies {
  eventRepository: EventRepository;
  registrationRepository: RegistrationRepository;
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Number of confirmed registrations (every role) for one event — a cheap
 * public counter for the contest website, unlike the full statistics. Same
 * visibility rule as the statistics: a missing or draft event is a 404.
 */
export async function getConfirmedCountFn(
  { idOrSlug }: Payload,
  { eventRepository, registrationRepository }: Dependencies,
): Promise<number> {
  const event = UUID_REGEX.test(idOrSlug)
    ? await eventRepository.get(idOrSlug)
    : await eventRepository.findBySlug(idOrSlug);
  if (!event || event.status === "draft") {
    throw new EventStatisticsNotFoundError();
  }

  return registrationRepository.countConfirmedByEvent(event.id);
}
