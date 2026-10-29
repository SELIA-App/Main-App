import {
  isStaff,
  type Principal,
  type ScheduleEntry,
  type ScheduleEntryOwner,
  type ScheduleLocation,
  type ScheduleMyTasks,
  type ScheduleOverlapRef,
  type ScheduleTaskDay,
  type ScheduleTaskEntry,
  type ScheduleWorkload,
} from "../../core";
import { sofiaDateOf } from "./dates";
import {
  ScheduleAccessDeniedError,
  ScheduleEventNotFoundError,
} from "./errors";
import {
  intervalOf,
  mergeIntervals,
  overlapsFor,
  placementsByOwner,
  toClock,
  type Interval,
} from "./intervals";
import type { ScheduleDependencies } from "./scheduleFns";
import { compareSlots, dayLabel, trimTime } from "./projection";
import { staffNameMap } from "./staffFns";

/**
 * The Staff tools: "Моите задачи" (the caller's own entries) and the workload
 * (busy time per Owner). Both are Staff only and read the Schedule without
 * creating it.
 */

type TaskDependencies = Pick<
  ScheduleDependencies,
  | "eventRepository"
  | "scheduleRepository"
  | "scheduleLocationRepository"
  | "scheduleEntryRepository"
  | "scheduleEntryOwnerRepository"
  | "participantDirectory"
  | "clock"
>;

/** Anyone who is not Staff, a juror included, is refused. */
function requireStaff(principal: Principal): void {
  if (!isStaff(principal)) throw new ScheduleAccessDeniedError();
}

/** The event's Schedule parts; empty when the Schedule does not exist yet. */
async function loadSchedule(eventId: string, dependencies: TaskDependencies) {
  const event = await dependencies.eventRepository.get(eventId);
  if (!event) throw new ScheduleEventNotFoundError();
  const schedule = await dependencies.scheduleRepository.findByEvent(event.id);
  if (!schedule) {
    return {
      event,
      locations: [] as ScheduleLocation[],
      entries: [] as ScheduleEntry[],
      owners: [] as ScheduleEntryOwner[],
    };
  }
  const [locations, entries] = await Promise.all([
    dependencies.scheduleLocationRepository.listBySchedule(schedule.id),
    dependencies.scheduleEntryRepository.listBySchedule(schedule.id),
  ]);
  const owners = await dependencies.scheduleEntryOwnerRepository.listByEntries(
    entries.map((entry) => entry.id),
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

/**
 * Busy time per Owner. An Owner's timed, live entries on each date merge into
 * blocks (overlapping or touching ones together), so shared time counts once.
 * Untimed, start-only and withdrawn entries are left out; hidden ones are not.
 * Owners are sorted by name; `date` narrows the result to one date.
 */
export async function getWorkloadFn(
  payload: { eventId: string; principal: Principal; date?: string },
  dependencies: TaskDependencies,
): Promise<ScheduleWorkload> {
  requireStaff(payload.principal);
  const { entries, owners } = await loadSchedule(payload.eventId, dependencies);
  const entriesById = new Map(entries.map((entry) => [entry.id, entry]));

  const busy = new Map<string, Map<string, { id: string; interval: Interval }[]>>();
  for (const owner of owners) {
    const entry = entriesById.get(owner.entryId);
    if (!entry || entry.withdrawnAt || !entry.endTime) continue;
    if (payload.date && entry.date !== payload.date) continue;
    const interval = intervalOf(entry.startTime, entry.endTime);
    if (!interval) continue;
    const days = busy.get(owner.ownerSubject) ?? new Map();
    days.set(entry.date, [
      ...(days.get(entry.date) ?? []),
      { id: entry.id, interval },
    ]);
    busy.set(owner.ownerSubject, days);
  }

  const names =
    busy.size > 0
      ? await staffNameMap(dependencies.participantDirectory)
      : new Map<string, string | null>();

  const result = [...busy].map(([subject, days]) => {
    const dayViews = [...days]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, items]) => {
        const blocks = mergeIntervals(items);
        return {
          date,
          totalMinutes: blocks.reduce((sum, b) => sum + b.end - b.start, 0),
          intervals: blocks.map((b) => ({
            start: toClock(b.start),
            end: toClock(b.end),
            entryIds: b.ids,
          })),
        };
      });
    return {
      subject,
      name: names.get(subject) ?? null,
      totalMinutes: dayViews.reduce((sum, d) => sum + d.totalMinutes, 0),
      days: dayViews,
    };
  });

  result.sort((a, b) =>
    (a.name ?? a.subject).localeCompare(b.name ?? b.subject, "bg"),
  );
  return { owners: result };
}
