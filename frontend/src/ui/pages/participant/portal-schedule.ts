import type { ScheduleDayView, ScheduleEntryView } from "@/core/entities";

/** "петък, 13 ноември" for a `YYYY-MM-DD` date (a calendar date, no time zone). */
export function formatPortalDay(date: string): string {
  return new Intl.DateTimeFormat("bg-BG", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  }).format(new Date(`${date}T00:00:00Z`));
}

/** „Ден 1 · петък, 13 ноември“, or just the date when the day has no label. */
export function portalDayHeading(day: Pick<ScheduleDayView, "date" | "label">): string {
  return day.label
    ? `${day.label} · ${formatPortalDay(day.date)}`
    : formatPortalDay(day.date);
}

/** „10:00–11:30“, „10:00“, or „Без час“. */
export function portalTimeRange(
  entry: Pick<ScheduleEntryView, "startTime" | "endTime">,
): string {
  if (!entry.startTime) return "Без час";
  return entry.endTime ? `${entry.startTime}–${entry.endTime}` : entry.startTime;
}

/** The key under which "already redirected to the Schedule" is remembered for the session. */
export const PORTAL_SCHEDULE_REDIRECT_KEY = "portal-schedule-redirected";

/**
 * Whether `/me` should send the participant to the Schedule now: there is an
 * active contest and it has not been done yet in this session. Marks the
 * session as redirected when it answers true. Storage may be unavailable
 * (private window), in which case it answers true only for the first call of
 * the page's life, since nothing can be remembered.
 */
export function takePortalScheduleRedirect(
  storage: Pick<Storage, "getItem" | "setItem"> | null,
): boolean {
  try {
    if (storage?.getItem(PORTAL_SCHEDULE_REDIRECT_KEY)) return false;
    storage?.setItem(PORTAL_SCHEDULE_REDIRECT_KEY, "1");
  } catch {
    // Storage blocked: redirect anyway, once per call site.
  }
  return true;
}
