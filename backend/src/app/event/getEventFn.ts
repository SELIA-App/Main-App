import {
  STAFF_PERMISSIONS,
  type Event,
  type EventRepository,
  type Principal,
} from "../../core";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface Payload {
  /** Event UUID or slug — a slug is never UUID-shaped (`eventSlugSchema`). */
  idOrSlug: string;
  principal: Principal;
}

interface Dependencies {
  eventRepository: EventRepository;
}

/**
 * One event by UUID or slug. Staff (any backoffice permission) get it
 * whatever its status; everyone else only while it is `open` — like the
 * `GET /events` catalog — and `null` otherwise.
 */
export async function getEventFn(
  payload: Payload,
  dependencies: Dependencies,
): Promise<Event | null> {
  const event = UUID_REGEX.test(payload.idOrSlug)
    ? await dependencies.eventRepository.get(payload.idOrSlug)
    : await dependencies.eventRepository.findBySlug(payload.idOrSlug);
  if (!event) return null;
  if (event.status === "open" || isStaff(payload.principal)) return event;
  return null;
}

function isStaff(principal: Principal): boolean {
  return STAFF_PERMISSIONS.some((permission) =>
    principal.scopes.includes(permission),
  );
}
