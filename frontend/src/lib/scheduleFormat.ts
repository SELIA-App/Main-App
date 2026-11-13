import type {
  ScheduleDayView,
  ScheduleEntryView,
  ScheduleOverlapRef,
} from "@/core/entities";

/** "петък, 13 ноември" for a `YYYY-MM-DD` date (calendar date, no time zone). */
export function formatDay(date: string): string {
  return new Intl.DateTimeFormat("bg-BG", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  }).format(new Date(`${date}T00:00:00Z`));
}

/** „Ден 1 · петък, 13 ноември“, or just the date when the day has no label. */
export function dayHeadingOf(date: string, label: string | null): string {
  return label ? `${label} · ${formatDay(date)}` : formatDay(date);
}

/** A day tab: the weekday and date ("пт 23.10") and, under it, "Ден 1" if any. */
export function dayTabLabelOf(
  date: string,
  label: string | null,
): { date: string; day: string | null } {
  const [, month, day] = date.split("-");
  const weekday = new Intl.DateTimeFormat("bg-BG", {
    weekday: "short",
    timeZone: "UTC",
  }).format(new Date(`${date}T00:00:00Z`));
  return { date: `${weekday} ${day}.${month}`, day: label };
}

/** "10:00–11:00", "10:00", or „Без час“. */
export function timeRangeOf(start: string | null, end: string | null): string {
  if (!start) return "Без час";
  return end ? `${start}–${end}` : start;
}

/** An entry for a confirmation: „Title“, its day, time and Location. */
export function entrySummaryOf(
  entry: ScheduleEntryView,
  days: readonly ScheduleDayView[],
): string {
  const day = days.find((d) => d.date === entry.date);
  return [
    `„${entry.title}“`,
    dayHeadingOf(entry.date, day?.label ?? null),
    timeRangeOf(entry.startTime, entry.endTime).toLowerCase(),
    entry.locationName,
  ]
    .filter(Boolean)
    .join(", ");
}

/** Display name of an Owner, with the fallback for an unresolved account. */
export function ownerName(owner: { name: string | null }): string {
  return owner.name ?? "Непознат потребител";
}

/** Resolves overlap entry ids to what a warning names; unknown ids are dropped. */
export function overlapRefs(
  ids: string[],
  entries: Map<string, ScheduleEntryView>,
): ScheduleOverlapRef[] {
  return ids.flatMap((id) => {
    const e = entries.get(id);
    return e
      ? [{ id, title: e.title, startTime: e.startTime, endTime: e.endTime }]
      : [];
  });
}

/** 200 -> "3 ч 20 мин", 60 -> "1 ч", 45 -> "45 мин". */
export function formatDuration(totalMinutes: number): string {
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  if (h === 0) return `${m} мин`;
  return m === 0 ? `${h} ч` : `${h} ч ${m} мин`;
}

/** Today in Sofia as `YYYY-MM-DD` (en-CA formats dates that way). */
export function todayInSofia(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Sofia" }).format(now);
}

/**
 * The day closest to `today` among `dates` (`YYYY-MM-DD`): today when it is one
 * of them, the first before they start, the last after they end, and the next
 * one on a day in between that has no programme.
 */
export function nearestDayOf(dates: string[], today: string): string | undefined {
  const sorted = [...dates].sort();
  if (sorted.length === 0) return undefined;
  return sorted.find((date) => date >= today) ?? sorted[sorted.length - 1];
}

/** A `?day=` value: a `YYYY-MM-DD` date, anything else is dropped. */
export function validateDaySearch(search: Record<string, unknown>): { day?: string } {
  return typeof search.day === "string" && /^\d{4}-\d{2}-\d{2}$/.test(search.day)
    ? { day: search.day }
    : {};
}

/** The day tab to show: the picked one while it exists, else today, else the first. */
export function activeDayOf(
  dates: string[],
  picked: string | null,
  today: string,
): string | undefined {
  if (picked && dates.includes(picked)) return picked;
  if (dates.includes(today)) return today;
  return dates[0];
}
