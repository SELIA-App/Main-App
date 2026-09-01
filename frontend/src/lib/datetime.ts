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

export function isOver18(birthdate: Date) {
  const _18thBirthday = new Date(birthdate.getFullYear() + 18, birthdate.getMonth(), birthdate.getDate());
  return new Date() >= _18thBirthday;
}
