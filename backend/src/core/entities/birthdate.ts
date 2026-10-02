/** Oldest accepted age in years. Copied (not shared) from frontend/src/lib/datetime.ts — keep in sync. */
export const MAX_BIRTHDATE_AGE_YEARS = 100;

const sofiaDateFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Sofia",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

function sofiaDateKey(date: Date): string {
  const parts = Object.fromEntries(
    sofiaDateFormatter.formatToParts(date).map(({ type, value }) => [type, value]),
  ) as Record<"year" | "month" | "day", string>;
  return `${parts.year}-${parts.month}-${parts.day}`;
}

/** True when a birthdate is within the inclusive Sofia-calendar-date bounds. */
export function isBirthdateInRange(
  value: string,
  today: Date = new Date(),
): boolean {
  const max = sofiaDateKey(today);
  const [year, month, day] = max.split("-").map(Number);
  const minDay = month === 2 && day === 29 ? 28 : day;
  const min = `${String(year! - MAX_BIRTHDATE_AGE_YEARS).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(minDay).padStart(2, "0")}`;
  return value >= min && value <= max;
}

/** True when the participant has reached `age` on the current Sofia date. */
export function isAtLeastAge(
  birthdate: string,
  age: number,
  today: Date = new Date(),
): boolean {
  const current = sofiaDateKey(today);
  const [year, month, day] = current.split("-");
  const cutoff = `${String(Number(year) - age).padStart(4, "0")}-${month}-${day}`;
  return birthdate <= cutoff;
}
