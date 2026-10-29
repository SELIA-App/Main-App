import type {
  Event,
  Schedule,
  ScheduleAudience,
  ScheduleDayView,
  ScheduleEntry,
  ScheduleEntryOwner,
  ScheduleEntryView,
  ScheduleLocation,
  ScheduleView,
} from "../../core";
import { addDays, daysBetween, sofiaDateOf } from "./dates";
import { markOf } from "./marks";

/**
 * Who is reading. Staff see everything; any other reader sees the entries
 * for their Audience (or for everyone), and never hidden ones or the
 * staff-only fields.
 */
export type ScheduleReader =
  | { kind: "staff"; canEdit: boolean }
  | { kind: "audience"; audience: ScheduleAudience };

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
  if (entry.hidden) return false;
  // A withdrawn entry stays, struck through, until its date has passed.
  if (entry.withdrawnAt && entry.date < today) return false;
  return (
    entry.audiences.length === 0 || entry.audiences.includes(reader.audience)
  );
}

/** Untimed entries first, then by start, end and title. */
function compareEntries(a: ScheduleEntryView, b: ScheduleEntryView): number {
  const byStart = (a.startTime ?? "").localeCompare(b.startTime ?? "");
  if (byStart !== 0) return byStart;
  const byEnd = (a.endTime ?? "").localeCompare(b.endTime ?? "");
  return byEnd !== 0 ? byEnd : a.title.localeCompare(b.title, "bg");
}

export function toEntryView(
  entry: ScheduleEntry,
  options: {
    now: Date;
    staff: boolean;
    locationNames: ReadonlyMap<string, string>;
    owners?: readonly ScheduleEntryOwner[];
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
    view.notes = entry.notes;
    view.owners = (options.owners ?? [])
      .filter((owner) => owner.entryId === entry.id)
      .map((owner) => ({ subject: owner.ownerSubject, task: owner.task }));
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
  reader: ScheduleReader;
  now: Date;
}

/**
 * The reader's view of the Schedule: the entries they may see, grouped by
 * date with Day labels and marks. A date with no visible entries is not shown,
 * entries outside the period are Staff-only, and while the Schedule is not
 * `visible` only Staff see anything.
 */
export function projectSchedule(input: ProjectionInput): ScheduleView {
  const { event, schedule, reader, now } = input;
  const staff = reader.kind === "staff";
  const period = schedulePeriod(event);
  const today = sofiaDateOf(now);
  const locationNames = new Map(input.locations.map((l) => [l.id, l.name]));

  const open = staff || (schedule?.visible ?? false);
  // Entries outside the period are kept for Staff only (flagged); jurors and
  // the Portal never see them.
  const entries = open
    ? input.entries.filter(
        (entry) =>
          readerSees(entry, reader, today) &&
          (staff || !isOutOfPeriod(entry.date, period)),
      )
    : [];

  const byDate = new Map<string, ScheduleEntryView[]>();
  for (const entry of entries) {
    const view = toEntryView(entry, {
      now,
      staff,
      locationNames,
      owners: input.owners,
    });
    byDate.set(entry.date, [...(byDate.get(entry.date) ?? []), view]);
  }

  const days: ScheduleDayView[] = [...byDate.keys()].sort().map((date) => ({
    date,
    label: dayLabel(event, date),
    outOfPeriod: isOutOfPeriod(date, period),
    entries: byDate.get(date)!.sort(compareEntries),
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
