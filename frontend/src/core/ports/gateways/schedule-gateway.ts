import type {
  ScheduleEntryInput,
  ScheduleEntryView,
  ScheduleLocationUsage,
  ScheduleView,
} from "../../entities/schedule";

export interface ScheduleGateway {
  /** `GET /events/:eventId/schedule`, the caller's projection (Staff or juror). */
  get(eventId: string): Promise<ScheduleView>;
  /** `PATCH /events/:eventId/schedule`, `schedule:admin`. */
  update(
    eventId: string,
    input: { visible?: boolean; timelineLocked?: boolean },
  ): Promise<void>;
  createEntry(eventId: string, input: ScheduleEntryInput): Promise<ScheduleEntryView>;
  /** Carries the `updatedAt` the client last saw; a stale one is a 409. */
  updateEntry(
    eventId: string,
    entryId: string,
    expectedUpdatedAt: string,
    input: ScheduleEntryInput,
  ): Promise<ScheduleEntryView>;
  setEntryHidden(
    eventId: string,
    entryId: string,
    expectedUpdatedAt: string,
    hidden: boolean,
  ): Promise<ScheduleEntryView>;
  setDayHidden(eventId: string, date: string, hidden: boolean): Promise<number>;
  withdrawEntry(
    eventId: string,
    entryId: string,
    expectedUpdatedAt: string,
  ): Promise<ScheduleEntryView>;
  restoreEntry(
    eventId: string,
    entryId: string,
    expectedUpdatedAt: string,
  ): Promise<ScheduleEntryView>;
  purgeEntry(
    eventId: string,
    entryId: string,
    expectedUpdatedAt: string,
  ): Promise<void>;
  listLocations(eventId: string): Promise<ScheduleLocationUsage[]>;
  createLocation(eventId: string, name: string): Promise<void>;
  renameLocation(eventId: string, locationId: string, name: string): Promise<void>;
  deleteLocation(eventId: string, locationId: string): Promise<void>;
}
