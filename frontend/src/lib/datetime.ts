/** Format a stored UTC ISO string as a `datetime-local` input value (local tz). */
export function toDateTimeLocal(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Convert a `datetime-local` value (local tz) to a UTC ISO string, or undefined. */
export function fromDateTimeLocal(local: string): string | undefined {
  if (!local) return undefined;
  return new Date(local).toISOString();
}

/** Short human display for a stored UTC ISO string, in the viewer's local tz. */
export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleString();
}

export const isOverAge = (birthdate: Date, age: number) =>
  new Date() >= new Date(birthdate.getFullYear() + age, birthdate.getMonth(), birthdate.getDate());

/**
 * The event's own wall clock. Staff screens show registration and audit times
 * in Sofia time regardless of where the viewer's browser is.
 */
const SOFIA_TZ = 'Europe/Sofia';

const sofiaParts = new Intl.DateTimeFormat('en-GB', {
  timeZone: SOFIA_TZ,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23'
});

function partsInSofia(iso: string) {
  const parts = Object.fromEntries(
    sofiaParts.formatToParts(new Date(iso)).map(p => [p.type, p.value])
  );
  return parts as Record<'year' | 'month' | 'day' | 'hour' | 'minute' | 'second', string>;
}

/** `dd.MM.yyyy` in Europe/Sofia; `—` when absent. */
export function formatSofiaDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const p = partsInSofia(iso);
  return `${p.day}.${p.month}.${p.year}`;
}

/** `dd.MM.yyyy HH:mm:ss` in Europe/Sofia; `—` when absent. */
export function formatSofiaDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const p = partsInSofia(iso);
  return `${p.day}.${p.month}.${p.year} ${p.hour}:${p.minute}:${p.second}`;
}

/** `HH:mm:ss` in Europe/Sofia; `—` when absent. */
export function formatSofiaTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const p = partsInSofia(iso);
  return `${p.hour}:${p.minute}:${p.second}`;
}

/**
 * `HH:mm` in Europe/Sofia, with the day only when it is not today:
 * „14:32“, „вчера 14:32“, „03.05.2026 14:32“; `—` when absent.
 */
export function formatSofiaRelativeDateTime(
  iso: string | null | undefined,
  now: Date = new Date(),
): string {
  if (!iso) return '—';
  const p = partsInSofia(iso);
  const time = `${p.hour}:${p.minute}`;
  const day = sofiaDayKey(iso);
  const today = sofiaDayKey(now.toISOString());
  if (day === today) return time;
  if (day === sofiaDayKey(sofiaDayStart(today, -1))) return `вчера ${time}`;
  return `${p.day}.${p.month}.${p.year} ${time}`;
}

/** Unit labels by count: [one, many]. Only „ден“ is spelled out in full. */
const RELATIVE_UNITS: [labels: [string, string], seconds: number][] = [
  [['г', 'г'], 365 * 24 * 3600],
  [['мес', 'мес'], 30 * 24 * 3600],
  [['седм', 'седм'], 7 * 24 * 3600],
  [['ден', 'дни'], 24 * 3600],
  [['ч', 'ч'], 3600],
  [['мин', 'мин'], 60],
];

/**
 * Compact age of `iso` relative to `now`: „сега“ under a minute, then
 * „5 мин“, „3 ч“, „1 ден“, „2 дни“, „3 седм“, „4 мес“, „1 г“ — the largest
 * whole unit. With `withPrefix` a past time reads „преди 5 мин“; a future
 * time always gets „след …“.
 */
export function formatRelativeTime(
  iso: string,
  now: Date = new Date(),
  { withPrefix = false }: { withPrefix?: boolean } = {},
): string {
  const seconds = (now.getTime() - new Date(iso).getTime()) / 1000;
  for (const [[one, many], size] of RELATIVE_UNITS) {
    const count = Math.trunc(Math.abs(seconds) / size);
    if (count >= 1) {
      const amount = `${count} ${count === 1 ? one : many}`;
      if (seconds < 0) return `след ${amount}`;
      return withPrefix ? `преди ${amount}` : amount;
    }
  }
  return 'сега';
}

/** The Europe/Sofia calendar day as a sortable `yyyy-MM-dd` key. */
export function sofiaDayKey(iso: string): string {
  const p = partsInSofia(iso);
  return `${p.year}-${p.month}-${p.day}`;
}

/**
 * The instant a Europe/Sofia calendar day (`yyyy-MM-dd`) begins, as a UTC ISO
 * string; `offsetDays` shifts the day first (e.g. 1 = the next day's start,
 * the exclusive end of `day`).
 */
export function sofiaDayStart(day: string, offsetDays = 0): string {
  const utcMidnight = Date.parse(`${day}T00:00:00Z`) + offsetDays * 86_400_000;
  const p = partsInSofia(new Date(utcMidnight).toISOString());
  const sofiaWall = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
  return new Date(utcMidnight - (sofiaWall - utcMidnight)).toISOString();
}

/** Oldest accepted age in years. Copied (not shared) from backend/src/core/entities/birthdate.ts — keep in sync. */
export const MAX_BIRTHDATE_AGE_YEARS = 100;

/** Inclusive `yyyy-MM-dd` bounds for a birthdate: today (Europe/Sofia) minus 100 years … today. */
export function getBirthdateRange(today: Date = new Date()): { min: string; max: string } {
  const max = sofiaDayKey(today.toISOString());
  const [year, month, day] = max.split('-').map(Number);
  const oldestDay = month === 2 && day === 29 ? 28 : day;
  const min = `${String(year! - MAX_BIRTHDATE_AGE_YEARS).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(oldestDay).padStart(2, '0')}`;
  return { min, max };
}

/** True when `value` (`yyyy-MM-dd`) lies within getBirthdateRange(today). */
export function isBirthdateInRange(value: string, today: Date = new Date()): boolean {
  const { min, max } = getBirthdateRange(today);
  return value >= min && value <= max;
}

/** True when the participant has reached `age` on the current Sofia date. */
export function isAtLeastAge(
  birthdate: string,
  age: number,
  today: Date = new Date(),
): boolean {
  const current = sofiaDayKey(today.toISOString());
  const [year, month, day] = current.split("-");
  const cutoff = `${String(Number(year) - age).padStart(4, "0")}-${month}-${day}`;
  return birthdate <= cutoff;
}
