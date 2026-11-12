import type {
  Event,
  Schedule,
  ScheduleAudience,
  ScheduleDayView,
  ScheduleEntry,
  ScheduleEntryOwner,
  ScheduleEntryView,
  ScheduleLocation,
  ScheduleOwnerView,
  ScheduleView,
} from "../../core";
import { addDays, daysBetween, sofiaDateOf } from "./dates";
import { markOf } from "./marks";
import { overlapsFor, placementsByOwner } from "./intervals";

/**
 * Who is reading. Staff see every entry, but the notes only when they are on
 * the event's team or edit the Schedule, and Overlaps only when they edit it.
 * Any other reader (a juror, or a Portal participant with one or more
 * Audiences) sees the entries for their Audiences (or for everyone), never the
 * staff-only fields, and hidden ones only with `seesHidden` (a juror; those
 * entries come flagged `hidden`). `seesWhileNotVisible`: the reader sees those
 * entries even while the Schedule is not `visible` (a juror).
 */
export type ScheduleReader =
  | { kind: "staff"; canEdit: boolean; seesNotes: boolean }
  | {
      kind: "audience";
      audiences: readonly ScheduleAudience[];
      seesWhileNotVisible?: boolean;
      seesHidden?: boolean;
    };

/** `HH:MM:SS` from Postgres -> `HH:MM`. */
export const trimTime = (time: string | null): string | null =>
  time ? time.slice(0, 5) : null;

/**
 * The Schedule's period: from `registrationOpensAt` (or `startsAt`) to
 * `endsAt` + 7 days, as Sofia dates. Null while the event has no dates.
 */
export function schedulePeriod(
  event: Pick<Event, "startsAt" | "endsAt" | "registrationOpensAt">,
): { from: string; to: string } | null {
  const start = event.registrationOpensAt ?? event.startsAt;
  const end = event.endsAt ?? event.startsAt;
  if (!start || !end) return null;
  return { from: sofiaDateOf(start), to: addDays(sofiaDateOf(end), 7) };
}

/** Whether `date` falls outside the Schedule's period (false when there is none). */
export function isOutOfPeriod(
  date: string,
  period: { from: string; to: string } | null,
): boolean {
  return period ? date < period.from || date > period.to : false;
}

/**
 * "Ден 1…N" for the event's own dates, "Ден 0" for the day before it starts,
 * null for every other date.
 */
export function dayLabel(
  event: Pick<Event, "startsAt" | "endsAt">,
  date: string,
): string | null {
  if (!event.startsAt) return null;
  const first = sofiaDateOf(event.startsAt);
  const last = event.endsAt ? sofiaDateOf(event.endsAt) : first;
  const offset = daysBetween(first, date);
  if (offset === -1) return "Ден 0";
  if (date >= first && date <= last) return `Ден ${offset + 1}`;
  return null;
}

/** Whether `reader` may see `entry` at all (before the Schedule's own `visible` flag). */
export function readerSees(
  entry: ScheduleEntry,
  reader: ScheduleReader,
  today: string,
): boolean {
  if (reader.kind === "staff") return true;
  if (entry.hidden && !reader.seesHidden) return false;
  // A withdrawn entry stays, struck through, until its date has passed.
  if (entry.withdrawnAt && entry.date < today) return false;
  return (
    entry.audiences.length === 0 || entry.audiences.some((audience) => reader.audiences.includes(audience))
  );
}

/** Untimed entries first, then by start, end and title (within one date). */
export function compareSlots(
  a: { startTime: string | null; endTime: string | null; title: string },
  b: { startTime: string | null; endTime: string | null; title: string },
): number {
  const byStart = (a.startTime ?? "").localeCompare(b.startTime ?? "");
  if (byStart !== 0) return byStart;
  const byEnd = (a.endTime ?? "").localeCompare(b.endTime ?? "");
  return byEnd !== 0 ? byEnd : a.title.localeCompare(b.title, "bg");
}

/**
 * Each entry's Owners as Staff see them: names from the Logto directory
 * (`names`, null when unknown) and the entries they overlap. Overlaps look at
 * every entry in `entries`, so pass the whole Schedule; with `overlaps: false`
 * every `overlapsWith` is empty.
 */
export function ownerViewsByEntry(input: {
  entries: readonly ScheduleEntry[];
  owners: readonly ScheduleEntryOwner[];
  names: ReadonlyMap<string, string | null>;
  overlaps?: boolean;
}): Map<string, ScheduleOwnerView[]> {
  const placements = placementsByOwner(input.entries, input.owners);
  const entriesById = new Map(input.entries.map((entry) => [entry.id, entry]));
  const byEntry = new Map<string, ScheduleOwnerView[]>();
  const ordered = [...input.owners].sort((a, b) => a.sortOrder - b.sortOrder);
  for (const owner of ordered) {
    const entry = entriesById.get(owner.entryId);
    if (!entry) continue;
    byEntry.set(entry.id, [
      ...(byEntry.get(entry.id) ?? []),
      {
        subject: owner.ownerSubject,
        name: input.names.get(owner.ownerSubject) ?? null,
        task: owner.task,
        overlapsWith:
          input.overlaps === false
            ? []
            : overlapsFor(entry, owner.ownerSubject, placements),
      },
    ]);
  }
  return byEntry;
}

export function toEntryView(
  entry: ScheduleEntry,
  options: {
    now: Date;
    staff: boolean;
    /** Staff only: whether the notes are included. */
    notes: boolean;
    locationNames: ReadonlyMap<string, string>;
    /** Staff only: the owner views by entry id (see `ownerViewsByEntry`). */
    ownersByEntry?: ReadonlyMap<string, ScheduleOwnerView[]>;
    /** Staff only: names by subject, for whoever wrote the entry last. */
    staffNames?: ReadonlyMap<string, string | null>;
  },
): ScheduleEntryView {
  const view: ScheduleEntryView = {
    id: entry.id,
    date: entry.date,
    startTime: trimTime(entry.startTime),
    endTime: trimTime(entry.endTime),
    title: entry.title,
    locationId: entry.locationId,
    locationName: entry.locationId
      ? (options.locationNames.get(entry.locationId) ?? null)
      : null,
    audiences: entry.audiences,
    description: entry.description,
    links: entry.links,
    mark: markOf(entry, options.now),
    withdrawnAt: entry.withdrawnAt,
    updatedAt: entry.updatedAt,
  };
  if (options.staff) {
    view.hidden = entry.hidden;
    if (options.notes) view.notes = entry.notes;
    view.owners = options.ownersByEntry?.get(entry.id) ?? [];
    view.updatedBy = entry.updatedBy
      ? {
          subject: entry.updatedBy,
          name: options.staffNames?.get(entry.updatedBy) ?? null,
        }
      : null;
  } else if (entry.hidden) {
    // Only a reader who sees hidden entries gets one (a juror).
    view.hidden = true;
  }
  return view;
}

export interface ProjectionInput {
  event: Event;
  /** Null when no Schedule exists yet (a juror opening a fresh event). */
  schedule: Schedule | null;
  locations: ScheduleLocation[];
  entries: ScheduleEntry[];
  /** Needed for Staff only. */
  owners: ScheduleEntryOwner[];
  /** Staff only: Owner names by subject from the Logto directory (null when unknown). */
  staffNames?: ReadonlyMap<string, string | null>;
  reader: ScheduleReader;
  now: Date;
}

/**
 * The reader's view of the Schedule: the entries they may see, grouped by
 * date with Day labels and marks. A date with no visible entries is not shown,
 * entries outside the period are Staff-only, and while the Schedule is not
 * `visible` only Staff and jurors see anything.
 */
export function projectSchedule(input: ProjectionInput): ScheduleView {
  const { event, schedule, reader, now } = input;
  const staff = reader.kind === "staff";
  const period = schedulePeriod(event);
  const today = sofiaDateOf(now);
  const locationNames = new Map(input.locations.map((l) => [l.id, l.name]));

  const open =
    staff ||
    (reader.kind === "audience" && reader.seesWhileNotVisible === true) ||
    (schedule?.visible ?? false);
  // Entries outside the period are kept for Staff only (flagged); jurors and
  // the Portal never see them.
  const entries = open
    ? input.entries.filter(
        (entry) =>
          readerSees(entry, reader, today) &&
          (staff || !isOutOfPeriod(entry.date, period)),
      )
    : [];

  // Overlaps need the whole Schedule, not just what this reader is shown.
  const ownersByEntry = staff
    ? ownerViewsByEntry({
        entries: input.entries,
        owners: input.owners,
        names: input.staffNames ?? new Map(),
        overlaps: reader.kind === "staff" && reader.canEdit,
      })
    : undefined;

  const byDate = new Map<string, ScheduleEntryView[]>();
  for (const entry of entries) {
    const view = toEntryView(entry, {
      now,
      staff,
      notes: reader.kind === "staff" && reader.seesNotes,
      locationNames,
      ownersByEntry,
      staffNames: input.staffNames,
    });
    byDate.set(entry.date, [...(byDate.get(entry.date) ?? []), view]);
  }

  const days: ScheduleDayView[] = [...byDate.keys()].sort().map((date) => ({
    date,
    label: dayLabel(event, date),
    outOfPeriod: isOutOfPeriod(date, period),
    entries: byDate.get(date)!.sort(compareSlots),
  }));

  return {
    id: schedule?.id ?? null,
    eventId: event.id,
    visible: schedule?.visible ?? false,
    timelineLocked: schedule?.timelineLocked ?? false,
    period,
    staff,
    canEdit: reader.kind === "staff" && reader.canEdit,
    locations: staff
      ? input.locations.map(({ id, name, sortOrder }) => ({
          id,
          name,
          sortOrder,
        }))
      : [],
    days,
  };
}
