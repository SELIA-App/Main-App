import type {
  ScheduleCopyInput,
  ScheduleCopyResult,
  ScheduleCopySource,
  ScheduleEntryHistoryItem,
  ScheduleEntryInput,
  ScheduleEntryView,
  ScheduleLocationUsage,
  ScheduleMoveInput,
  ScheduleMyTasksDay,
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
  /** The entry and its Owners in one write. */
  createEntry(eventId: string, input: ScheduleEntryInput): Promise<ScheduleEntryView>;
  /** Carries the `updatedAt` the client last saw; a stale one is a 409. Replaces the Owners too. */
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
  /**
   * The entry is sent whole: its date, times and title go in the body so the
   * history keeps what was withdrawn (or purged, below).
   */
  withdrawEntry(eventId: string, entry: ScheduleEntryView): Promise<ScheduleEntryView>;
  restoreEntry(
    eventId: string,
    entryId: string,
    expectedUpdatedAt: string,
  ): Promise<ScheduleEntryView>;
  purgeEntry(eventId: string, entry: ScheduleEntryView): Promise<void>;
  /** `POST …/entries/:entryId/move`: a timeline drag; refused while locked. */
  moveEntry(
    eventId: string,
    entryId: string,
    expectedUpdatedAt: string,
    input: ScheduleMoveInput,
  ): Promise<ScheduleEntryView>;
  /** `GET …/schedule/entries/:entryId/history` (Staff), newest first. */
  entryHistory(eventId: string, entryId: string): Promise<ScheduleEntryHistoryItem[]>;
  /** `GET …/schedule/my-tasks` (Staff). */
  myTasks(eventId: string): Promise<{ days: ScheduleMyTasksDay[] }>;
  listLocations(eventId: string): Promise<ScheduleLocationUsage[]>;
  createLocation(eventId: string, name: string): Promise<void>;
  renameLocation(eventId: string, locationId: string, name: string): Promise<void>;
  deleteLocation(eventId: string, locationId: string): Promise<void>;
  /** `GET …/schedule/copy-source?sourceEventId=`: the other event's entries and Locations. */
  copySource(eventId: string, sourceEventId: string): Promise<ScheduleCopySource>;
  /** `POST …/schedule/copy`: adds the chosen entries (hidden, no Owners) and Locations. */
  copy(eventId: string, input: ScheduleCopyInput): Promise<ScheduleCopyResult>;
  /** `GET …/schedule/export.xlsx`: the Schedule as an Excel workbook. */
  exportExcel(eventId: string): Promise<Blob>;
}
