import type { ScheduleCache, ScheduleSnapshot } from "../../core";
import type { ScheduleDependencies } from "./scheduleFns";

/**
 * The read side of the Schedule cache. Every read use-case takes its stored
 * parts from here; every Schedule write clears them (the HTTP layer does it
 * after the write commits, see `http/routes/schedule-routes.ts`).
 */

export type ScheduleSnapshotSource = Pick<
  ScheduleDependencies,
  | "scheduleRepository"
  | "scheduleLocationRepository"
  | "scheduleEntryRepository"
  | "scheduleEntryOwnerRepository"
> & { scheduleCache: ScheduleCache };

/**
 * The event's Schedule parts: from the cache when present, else read from
 * storage and cached. Creates nothing; a missing Schedule is an empty snapshot.
 */
export async function loadScheduleSnapshot(
  eventId: string,
  dependencies: ScheduleSnapshotSource,
): Promise<ScheduleSnapshot> {
  const { scheduleCache } = dependencies;
  const cached = scheduleCache.get(eventId);
  if (cached) return cached;

  const generation = scheduleCache.generation(eventId);
  const snapshot = await readSnapshot(eventId, dependencies);
  scheduleCache.store(eventId, snapshot, generation);
  return snapshot;
}

async function readSnapshot(
  eventId: string,
  dependencies: ScheduleSnapshotSource,
): Promise<ScheduleSnapshot> {
  const schedule = await dependencies.scheduleRepository.findByEvent(eventId);
  if (!schedule) {
    return { schedule: null, locations: [], entries: [], owners: [] };
  }
  const [locations, entries] = await Promise.all([
    dependencies.scheduleLocationRepository.listBySchedule(schedule.id),
    dependencies.scheduleEntryRepository.listBySchedule(schedule.id),
  ]);
  const owners = await dependencies.scheduleEntryOwnerRepository.listByEntries(
    entries.map((entry) => entry.id),
  );
  return { schedule, locations, entries, owners };
}
