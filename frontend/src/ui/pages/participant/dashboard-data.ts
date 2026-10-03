import type { EventDto, RegistrationStatus } from '@/core/entities';
// Relative + .ts so `node --test tests/dashboard-data.test.mjs` can load it
// without the Vite `@/` alias (type-only imports are erased).
import { isCancelledRegistrationStatus } from '../../../core/entities/registration.ts';

export type RegistrationGroup = 'current' | 'past' | 'cancelled';

export function getRegistrationGroup(
  registration: { status: RegistrationStatus; eventEndsAt: string | null },
  now: number,
): RegistrationGroup {
  if (isCancelledRegistrationStatus(registration.status)) return 'cancelled';
  // A closed sign-up window or a check-in does not mean the event has ended.
  // Without an end date, keep the registration current rather than guessing.
  const end = registration.eventEndsAt ? Date.parse(registration.eventEndsAt) : NaN;
  return Number.isFinite(end) && end <= now ? 'past' : 'current';
}

export function isRegistrationOpen(
  event: Pick<EventDto, 'status' | 'registrationOpensAt' | 'registrationClosesAt'>,
  now: number,
): boolean {
  return event.status === 'open'
    && (!event.registrationOpensAt || Date.parse(event.registrationOpensAt) <= now)
    && (!event.registrationClosesAt || now <= Date.parse(event.registrationClosesAt));
}

const deadlineFormatter = new Intl.DateTimeFormat('bg-BG', {
  timeZone: 'Europe/Sofia',
  day: '2-digit', month: '2-digit', year: 'numeric',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

export function formatRegistrationDeadline(value: string | null): string {
  if (!value || !Number.isFinite(Date.parse(value))) return 'Без обявен краен срок';
  return `До ${deadlineFormatter.format(new Date(value))} ч.`;
}
