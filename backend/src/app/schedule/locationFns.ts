import {
  isStaff,
  type CreateScheduleLocationBody,
  type Principal,
  type ScheduleLocation,
  type ScheduleLocationUsage,
  type UpdateScheduleLocationBody,
} from "../../core";
import {
  ScheduleAccessDeniedError,
  ScheduleLocationInUseError,
  ScheduleLocationNotFoundError,
} from "./errors";
import { ensureSchedule, type ScheduleDependencies } from "./scheduleFns";

/** Location reads and writes are not cached (the HTTP layer clears the cache on writes). */
type Dependencies = Omit<ScheduleDependencies, "scheduleCache">;

/** Staff list the Locations, each with how many entries use it. */
export async function listLocationsFn(
  payload: { eventId: string; principal: Principal },
  dependencies: Dependencies,
): Promise<ScheduleLocationUsage[]> {
  if (!isStaff(payload.principal)) throw new ScheduleAccessDeniedError();
  const schedule = await ensureSchedule(payload.eventId, dependencies);
  const [locations, entries] = await Promise.all([
    dependencies.scheduleLocationRepository.listBySchedule(schedule.id),
    dependencies.scheduleEntryRepository.listBySchedule(schedule.id),
  ]);
  return locations.map((location) => ({
    ...location,
    usage: entries.filter((entry) => entry.locationId === location.id).length,
  }));
}

export async function createLocationFn(
  payload: { eventId: string; input: CreateScheduleLocationBody },
  dependencies: Dependencies,
): Promise<ScheduleLocation> {
  const schedule = await ensureSchedule(payload.eventId, dependencies);
  const existing = await dependencies.scheduleLocationRepository.listBySchedule(
    schedule.id,
  );
  const sortOrder =
    payload.input.sortOrder ??
    existing.reduce((max, l) => Math.max(max, l.sortOrder), -1) + 1;
  return dependencies.scheduleLocationRepository.create({
    scheduleId: schedule.id,
    name: payload.input.name,
    sortOrder,
  });
}

async function loadLocation(
  eventId: string,
  locationId: string,
  dependencies: Dependencies,
): Promise<ScheduleLocation> {
  const schedule = await dependencies.scheduleRepository.findByEvent(eventId);
  const location = schedule
    ? await dependencies.scheduleLocationRepository.get(locationId)
    : null;
  if (!schedule || !location || location.scheduleId !== schedule.id) {
    throw new ScheduleLocationNotFoundError();
  }
  return location;
}

/** Renaming is a plain update: every entry shows the new name. */
export async function updateLocationFn(
  payload: {
    eventId: string;
    locationId: string;
    input: UpdateScheduleLocationBody;
  },
  dependencies: Dependencies,
): Promise<ScheduleLocation> {
  const location = await loadLocation(
    payload.eventId,
    payload.locationId,
    dependencies,
  );
  const updated = await dependencies.scheduleLocationRepository.update(
    location.id,
    payload.input,
  );
  return updated ?? location;
}

/** A Location in use cannot be deleted; the error reports how many entries use it. */
export async function deleteLocationFn(
  payload: { eventId: string; locationId: string },
  dependencies: Dependencies,
): Promise<void> {
  const location = await loadLocation(
    payload.eventId,
    payload.locationId,
    dependencies,
  );
  const usage = await dependencies.scheduleEntryRepository.countByLocation(
    location.id,
  );
  if (usage > 0) throw new ScheduleLocationInUseError(usage);
  await dependencies.scheduleLocationRepository.delete(location.id);
}
