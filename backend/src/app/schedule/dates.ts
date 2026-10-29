/**
 * Calendar-date helpers for the Schedule. Dates are `YYYY-MM-DD` strings and
 * "today" is always the date in Europe/Sofia, whatever the server's zone.
 */
const sofiaDateFormat = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Sofia",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** The Europe/Sofia calendar date of an instant. */
export function sofiaDateOf(instant: Date): string {
  return sofiaDateFormat.format(instant);
}

const DAY_MS = 24 * 60 * 60 * 1000;

const toUtcMs = (date: string) => Date.parse(`${date}T00:00:00Z`);

/** `date` moved by `days` calendar days (negative goes back). */
export function addDays(date: string, days: number): string {
  return new Date(toUtcMs(date) + days * DAY_MS).toISOString().slice(0, 10);
}

/** Whole calendar days from `from` to `to` (negative if `to` is earlier). */
export function daysBetween(from: string, to: string): number {
  return Math.round((toUtcMs(to) - toUtcMs(from)) / DAY_MS);
}
