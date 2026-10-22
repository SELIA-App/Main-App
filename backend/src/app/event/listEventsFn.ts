import {
  STAFF_PERMISSIONS,
  type Event,
  type EventRepository,
  type JuryAssignmentRepository,
  type Principal,
} from "../../core";

interface Dependencies {
  eventRepository: EventRepository;
  juryAssignmentRepository: JuryAssignmentRepository;
}

/**
 * The staff event picker. A caller whose only staff permission is
 * `scoring:jury` sees just the events they hold a jury assignment in;
 * everyone else with a staff permission sees every event.
 */
export async function listEventsFn(
  dependencies: Dependencies,
  principal: Principal,
): Promise<Event[]> {
  const events = await dependencies.eventRepository.getAll();
  if (!isJuryOnly(principal)) return events;

  const assignments =
    await dependencies.juryAssignmentRepository.listBySubject(
      principal.subject,
    );
  const assignedEventIds = new Set(assignments.map((a) => a.eventId));
  return events.filter((event) => assignedEventIds.has(event.id));
}

function isJuryOnly(principal: Principal): boolean {
  const held = STAFF_PERMISSIONS.filter((permission) =>
    principal.scopes.includes(permission),
  );
  return held.length === 1 && held[0] === "scoring:jury";
}
