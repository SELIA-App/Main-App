import type {
  CreateScheduleEntryChangeInput,
  CreateScheduleEntryInput,
  CreateScheduleInput,
  CreateScheduleLocationInput,
  Schedule,
  ScheduleEntry,
  ScheduleEntryChange,
  ScheduleEntryOwner,
  ScheduleLocation,
} from "../../entities/schedule";
import type { GenericRepository } from "./generic-repository";

export interface ScheduleRepository
  extends GenericRepository<Schedule, CreateScheduleInput> {
  findByEvent(eventId: string): Promise<Schedule | null>;
  /** The event's Schedule, created if it does not exist yet (atomic, race-free). */
  ensureForEvent(eventId: string): Promise<Schedule>;
}

export interface ScheduleLocationRepository
  extends GenericRepository<ScheduleLocation, CreateScheduleLocationInput> {
  listBySchedule(scheduleId: string): Promise<ScheduleLocation[]>;
}

export interface ScheduleEntryRepository
  extends GenericRepository<ScheduleEntry, CreateScheduleEntryInput> {
  listBySchedule(scheduleId: string): Promise<ScheduleEntry[]>;
  listByDate(scheduleId: string, date: string): Promise<ScheduleEntry[]>;
  countByLocation(locationId: string): Promise<number>;
}

export interface ScheduleEntryOwnerRepository {
  listByEntries(entryIds: string[]): Promise<ScheduleEntryOwner[]>;
  /** Replaces the entry's owners with `owners`, in the given order. */
  replaceForEntry(
    entryId: string,
    owners: { subject: string; task: string }[],
  ): Promise<void>;
}

/** The history of an entry: one row per write. */
export interface ScheduleEntryChangeRepository {
  record(input: CreateScheduleEntryChangeInput): Promise<void>;
  /** Oldest first. */
  listByEntry(entryId: string): Promise<ScheduleEntryChange[]>;
}
