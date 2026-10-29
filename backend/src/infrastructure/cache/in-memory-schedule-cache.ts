import type { ScheduleCache, ScheduleSnapshot } from "../../core";

/**
 * A process-local {@link ScheduleCache}. It assumes one server instance: a
 * second instance would keep its own copy and need a shared cache instead.
 * Nothing is evicted; there is one entry per event that has been read.
 */
export function createInMemoryScheduleCache(): ScheduleCache {
  const snapshots = new Map<string, ScheduleSnapshot>();
  const generations = new Map<string, number>();

  return {
    get: (eventId) => snapshots.get(eventId),
    generation: (eventId) => generations.get(eventId) ?? 0,
    store(eventId, snapshot, generation) {
      // A write ran while this snapshot was being read: it may be stale.
      if ((generations.get(eventId) ?? 0) !== generation) return;
      snapshots.set(eventId, snapshot);
    },
    invalidate(eventId) {
      generations.set(eventId, (generations.get(eventId) ?? 0) + 1);
      snapshots.delete(eventId);
    },
  };
}
