import type {
  CopyScheduleBody,
  Event,
  EventRepository,
  ScheduleCopyResult,
  ScheduleCopySource,
  ScheduleEntry,
  ScheduleEntryChangeRepository,
  ScheduleEntryRepository,
  ScheduleLocation,
  ScheduleLocationRepository,
  ScheduleRepository,
} from "../../core";
import { addDays, daysBetween, sofiaDateOf } from "./dates";
import {
  ScheduleCopyRefusedError,
  ScheduleEventNotFoundError,
} from "./errors";
import { compareSlots, dayLabel, trimTime } from "./projection";
import { ensureSchedule } from "./scheduleFns";

/**
 * Copy from another event. The copy only ever adds: it never touches an
 * existing entry or Location. Copied entries arrive hidden, with no Owners.
 */

export interface CopyDependencies {
  eventRepository: EventRepository;
  scheduleRepository: ScheduleRepository;
  scheduleLocationRepository: ScheduleLocationRepository;
  scheduleEntryRepository: ScheduleEntryRepository;
  scheduleEntryChangeRepository: ScheduleEntryChangeRepository;
}

async function eventOrThrow(
  eventId: string,
  dependencies: Pick<CopyDependencies, "eventRepository">,
): Promise<Event> {
  const event = await dependencies.eventRepository.get(eventId);
  if (!event) throw new ScheduleEventNotFoundError();
  return event;
}

function refuseSameEvent(eventId: string, sourceEventId: string): void {
  if (eventId === sourceEventId) {
    throw new ScheduleCopyRefusedError("Програмата се копира от друго събитие");
  }
}

/** The source's live (not withdrawn) entries and all its Locations, for the picker. */
export async function getCopySourceFn(
  payload: { eventId: string; sourceEventId: string },
  dependencies: CopyDependencies,
): Promise<ScheduleCopySource> {
  refuseSameEvent(payload.eventId, payload.sourceEventId);
  await eventOrThrow(payload.eventId, dependencies);
  const source = await eventOrThrow(payload.sourceEventId, dependencies);
  const schedule = await dependencies.scheduleRepository.findByEvent(source.id);
  if (!schedule) return { entries: [], locations: [] };

  const [locations, entries] = await Promise.all([
    dependencies.scheduleLocationRepository.listBySchedule(schedule.id),
    dependencies.scheduleEntryRepository.listBySchedule(schedule.id),
  ]);
  const names = new Map(locations.map((l) => [l.id, l.name]));
  const live = entries
    .filter((entry) => !entry.withdrawnAt)
    .sort((a, b) => a.date.localeCompare(b.date) || compareSlots(a, b));

  return {
    entries: live.map((entry) => ({
      id: entry.id,
      date: entry.date,
      dayLabel: dayLabel(source, entry.date),
      startTime: trimTime(entry.startTime),
      endTime: trimTime(entry.endTime),
      title: entry.title,
      locationName: entry.locationId
        ? (names.get(entry.locationId) ?? null)
        : null,
      audiences: entry.audiences,
      hidden: entry.hidden,
    })),
    locations: [...locations]
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map(({ id, name, sortOrder }) => ({ id, name, sortOrder })),
  };
}

/**
 * Copies the chosen entries and Locations from another event into this one.
 * Dates move by the difference between the two events' start dates. A Location
 * is matched by name in the target; a missing one is added. Run inside one
 * transaction (the route does) so a refusal leaves nothing behind.
 */
export async function copyScheduleFn(
  payload: { eventId: string; actor: string; input: CopyScheduleBody },
  dependencies: CopyDependencies,
): Promise<ScheduleCopyResult> {
  const { sourceEventId, entryIds, locationIds } = payload.input;
  refuseSameEvent(payload.eventId, sourceEventId);
  const target = await eventOrThrow(payload.eventId, dependencies);
  const source = await eventOrThrow(sourceEventId, dependencies);
  if (!source.startsAt || !target.startsAt) {
    throw new ScheduleCopyRefusedError(
      "И двете събития трябва да имат начална дата",
    );
  }
  const shift = daysBetween(
    sofiaDateOf(source.startsAt),
    sofiaDateOf(target.startsAt),
  );

  const sourceSchedule = await dependencies.scheduleRepository.findByEvent(
    source.id,
  );
  const [sourceLocations, sourceEntries] = sourceSchedule
    ? await Promise.all([
        dependencies.scheduleLocationRepository.listBySchedule(sourceSchedule.id),
        dependencies.scheduleEntryRepository.listBySchedule(sourceSchedule.id),
      ])
    : [[] as ScheduleLocation[], [] as ScheduleEntry[]];

  const wantedEntries = new Set(entryIds);
  const chosen = sourceEntries.filter((entry) => wantedEntries.has(entry.id));
  if (
    chosen.length !== wantedEntries.size ||
    chosen.some((entry) => entry.withdrawnAt)
  ) {
    throw new ScheduleCopyRefusedError(
      "Някой от записите не е в програмата на източника или отпада",
    );
  }

  const wantedLocations = new Set(locationIds);
  const chosenLocations = sourceLocations.filter((l) => wantedLocations.has(l.id));
  if (chosenLocations.length !== wantedLocations.size) {
    throw new ScheduleCopyRefusedError(
      "Някое от местата не е в програмата на източника",
    );
  }

  const targetSchedule = await ensureSchedule(target.id, dependencies);
  const targetLocations = await dependencies.scheduleLocationRepository.listBySchedule(
    targetSchedule.id,
  );
  const idByName = new Map(targetLocations.map((l) => [l.name, l.id]));
  let nextSortOrder =
    targetLocations.reduce((max, l) => Math.max(max, l.sortOrder), -1) + 1;

  // Every source Location the copy needs: chosen ones and those the entries use.
  const neededIds = new Set([
    ...chosenLocations.map((l) => l.id),
    ...chosen.flatMap((entry) => (entry.locationId ? [entry.locationId] : [])),
  ]);
  const targetIdOf = new Map<string, string>();
  let addedLocations = 0;
  for (const sourceLocation of [...sourceLocations].sort(
    (a, b) => a.sortOrder - b.sortOrder,
  )) {
    if (!neededIds.has(sourceLocation.id)) continue;
    const existing = idByName.get(sourceLocation.name);
    if (existing) {
      targetIdOf.set(sourceLocation.id, existing);
      continue;
    }
    const created = await dependencies.scheduleLocationRepository.create({
      scheduleId: targetSchedule.id,
      name: sourceLocation.name,
      sortOrder: nextSortOrder++,
    });
    idByName.set(created.name, created.id);
    targetIdOf.set(sourceLocation.id, created.id);
    addedLocations += 1;
  }

  for (const entry of chosen.sort(
    (a, b) => a.date.localeCompare(b.date) || compareSlots(a, b),
  )) {
    const copied = await dependencies.scheduleEntryRepository.create({
      scheduleId: targetSchedule.id,
      date: addDays(entry.date, shift),
      startTime: entry.startTime,
      endTime: entry.endTime,
      title: entry.title,
      locationId: entry.locationId
        ? (targetIdOf.get(entry.locationId) ?? null)
        : null,
      audiences: entry.audiences,
      description: entry.description,
      notes: entry.notes,
      links: entry.links,
      // Copied entries are never shown: no marks until someone shows them.
      hidden: true,
      shownAt: null,
      changedAt: null,
      withdrawnAt: null,
      updatedBy: payload.actor,
    });
    await dependencies.scheduleEntryChangeRepository.record({
      entryId: copied.id,
      actorSubject: payload.actor,
      action: "copied",
      changes: [],
    });
  }

  return { entries: chosen.length, locations: addedLocations };
}
