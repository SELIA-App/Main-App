import type {
  Schedule,
  ScheduleEntry,
  ScheduleEntryOwner,
  ScheduleLocation,
} from "../../entities/schedule";

/** One event's stored Schedule parts; `schedule` is null while none exists. */
export interface ScheduleSnapshot {
  schedule: Schedule | null;
  locations: ScheduleLocation[];
  entries: ScheduleEntry[];
  owners: ScheduleEntryOwner[];
}

/**
 * The per-event cache of the stored Schedule that the read use-cases share.
 * Snapshots are read-only: a reader must not mutate what `get` returns.
 *
 * `generation` and `store` guard against a race: a reader takes the generation
 * before it loads, and `store` drops the snapshot if `invalidate` ran since. So
 * a read that overlapped a write cannot leave the old state cached.
 */
export interface ScheduleCache {
  get(eventId: string): ScheduleSnapshot | undefined;
  generation(eventId: string): number;
  store(eventId: string, snapshot: ScheduleSnapshot, generation: number): void;
  /** Drops the event's snapshot and bumps its generation. Call after a write commits. */
  invalidate(eventId: string): void;
}
