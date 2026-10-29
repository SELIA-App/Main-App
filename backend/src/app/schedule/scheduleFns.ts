import {
  isJuror,
  isStaff,
  principalHasScopes,
  type Clock,
  type EventRepository,
  type Principal,
  type Schedule,
  type ScheduleEntryOwnerRepository,
  type ScheduleEntryRepository,
  type ScheduleLocationRepository,
  type ScheduleRepository,
  type ScheduleView,
  type UpdateScheduleBody,
} from "../../core";
import {
  ScheduleAccessDeniedError,
  ScheduleEventNotFoundError,
} from "./errors";
import { projectSchedule, type ScheduleReader } from "./projection";

export interface ScheduleDependencies {
  eventRepository: EventRepository;
  scheduleRepository: ScheduleRepository;
  scheduleLocationRepository: ScheduleLocationRepository;
  scheduleEntryRepository: ScheduleEntryRepository;
  scheduleEntryOwnerRepository: ScheduleEntryOwnerRepository;
  clock: Clock;
}

/** The event's Schedule, created on first use; 404 if the event is gone. */
export async function ensureSchedule(
  eventId: string,
  dependencies: Pick<ScheduleDependencies, "eventRepository" | "scheduleRepository">,
): Promise<Schedule> {
  const event = await dependencies.eventRepository.get(eventId);
  if (!event) throw new ScheduleEventNotFoundError();
  return dependencies.scheduleRepository.ensureForEvent(eventId);
}

/** Staff (any backoffice permission but only `scoring:jury`) or a juror may read. */
export function readerOf(principal: Principal): ScheduleReader {
  if (isStaff(principal)) {
    return {
      kind: "staff",
      canEdit: principalHasScopes(principal, ["schedule:admin"]),
    };
  }
  if (isJuror(principal)) return { kind: "audience", audience: "jury" };
  throw new ScheduleAccessDeniedError();
}

/**
 * The reader's projection of the event's Schedule. Opening it as Staff creates
 * the Schedule if it does not exist yet; a juror never creates one.
 */
export async function getScheduleFn(
  payload: { eventId: string; principal: Principal },
  dependencies: ScheduleDependencies,
): Promise<ScheduleView> {
  const reader = readerOf(payload.principal);
  const event = await dependencies.eventRepository.get(payload.eventId);
  if (!event) throw new ScheduleEventNotFoundError();

  const schedule =
    reader.kind === "staff"
      ? await dependencies.scheduleRepository.ensureForEvent(event.id)
      : await dependencies.scheduleRepository.findByEvent(event.id);

  const [locations, entries] = schedule
    ? await Promise.all([
        dependencies.scheduleLocationRepository.listBySchedule(schedule.id),
        dependencies.scheduleEntryRepository.listBySchedule(schedule.id),
      ])
    : [[], []];
  const owners =
    reader.kind === "staff"
      ? await dependencies.scheduleEntryOwnerRepository.listByEntries(
          entries.map((entry) => entry.id),
        )
      : [];

  return projectSchedule({
    event,
    schedule,
    locations,
    entries,
    owners,
    reader,
    now: dependencies.clock.now(),
  });
}

/** Switch the Schedule's visible flag and/or the timeline lock. */
export async function updateScheduleFn(
  payload: { eventId: string; input: UpdateScheduleBody },
  dependencies: Pick<ScheduleDependencies, "eventRepository" | "scheduleRepository">,
): Promise<Schedule> {
  const schedule = await ensureSchedule(payload.eventId, dependencies);
  const updated = await dependencies.scheduleRepository.update(
    schedule.id,
    payload.input,
  );
  return updated ?? schedule;
}
