import type {
  Schedule,
  ScheduleEntry,
  ScheduleEntryOwner,
  ScheduleLocation,
} from "../../core";
import type { ScheduleDependencies } from "./scheduleFns";

/** The stored parts of one event's Schedule; `schedule` is null when it does not exist yet. */
export interface ScheduleSnapshot {
  schedule: Schedule | null;
  locations: ScheduleLocation[];
  entries: ScheduleEntry[];
  owners: ScheduleEntryOwner[];
}

export type ScheduleSnapshotSource = Pick<
  ScheduleDependencies,
  | "scheduleRepository"
  | "scheduleLocationRepository"
  | "scheduleEntryRepository"
  | "scheduleEntryOwnerRepository"
>;

/** Reads the event's Schedule parts from storage. Creates nothing. */
export async function loadScheduleSnapshot(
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
