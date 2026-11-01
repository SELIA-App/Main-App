import {
  isStaff,
  type Principal,
  type ScheduleMyTasks,
  type ScheduleOverlapRef,
  type ScheduleTaskDay,
  type ScheduleTaskEntry,
} from "../../core";
import { sofiaDateOf } from "./dates";
import {
  ScheduleAccessDeniedError,
  ScheduleEventNotFoundError,
} from "./errors";
import { overlapsFor, placementsByOwner } from "./intervals";
import type { ScheduleDependencies } from "./scheduleFns";
import { compareSlots, dayLabel, trimTime } from "./projection";
import { loadScheduleSnapshot } from "./snapshot";

/**
 * "Моите задачи": the caller's own entries. Staff only; reads the Schedule
 * without creating it.
 */

type TaskDependencies = Pick<
  ScheduleDependencies,
  | "eventRepository"
  | "scheduleRepository"
  | "scheduleLocationRepository"
  | "scheduleEntryRepository"
  | "scheduleEntryOwnerRepository"
  | "participantDirectory"
  | "scheduleCache"
  | "clock"
>;

/** Anyone who is not Staff, a juror included, is refused. */
function requireStaff(principal: Principal): void {
  if (!isStaff(principal)) throw new ScheduleAccessDeniedError();
}

/** The event and its Schedule parts (from the cache); empty when the Schedule does not exist yet. */
async function loadSchedule(eventId: string, dependencies: TaskDependencies) {
  const event = await dependencies.eventRepository.get(eventId);
  if (!event) throw new ScheduleEventNotFoundError();
  const { locations, entries, owners } = await loadScheduleSnapshot(
    event.id,
    dependencies,
  );
  return { event, locations, entries, owners };
}

/**
 * The caller's entries, by date and then by time. Withdrawn entries stay,
 * flagged, until their date has passed; hidden ones are included.
 */
export async function getMyTasksFn(
  payload: { eventId: string; principal: Principal },
  dependencies: TaskDependencies,
): Promise<ScheduleMyTasks> {
  requireStaff(payload.principal);
  const { event, locations, entries, owners } = await loadSchedule(
    payload.eventId,
    dependencies,
  );
  const subject = payload.principal.subject;
  const today = sofiaDateOf(dependencies.clock.now());
  const locationNames = new Map(locations.map((l) => [l.id, l.name]));
  const entriesById = new Map(entries.map((entry) => [entry.id, entry]));
  const placements = placementsByOwner(entries, owners);
  const overlapRef = (id: string): ScheduleOverlapRef => {
    const other = entriesById.get(id)!;
    return {
      id,
      title: other.title,
      startTime: trimTime(other.startTime),
      endTime: trimTime(other.endTime),
    };
  };

  const rows: ScheduleTaskEntry[] = [];
  for (const owner of owners) {
    if (owner.ownerSubject !== subject) continue;
    const entry = entriesById.get(owner.entryId);
    if (!entry) continue;
    if (entry.withdrawnAt && entry.date < today) continue;
    rows.push({
      id: entry.id,
      date: entry.date,
      startTime: trimTime(entry.startTime),
      endTime: trimTime(entry.endTime),
      title: entry.title,
      locationName: entry.locationId
        ? (locationNames.get(entry.locationId) ?? null)
        : null,
      hidden: entry.hidden,
      withdrawn: entry.withdrawnAt !== null,
      task: owner.task,
      overlapsWith: overlapsFor(entry, subject, placements).map(overlapRef),
    });
  }

  rows.sort((a, b) => a.date.localeCompare(b.date) || compareSlots(a, b));
  const days: ScheduleTaskDay[] = [];
  for (const row of rows) {
    const last = days.at(-1);
    if (last && last.date === row.date) {
      last.entries.push(row);
    } else {
      days.push({
        date: row.date,
        dayLabel: dayLabel(event, row.date),
        entries: [row],
      });
    }
  }
  return { days };
}
