import type { EventDto } from '@/core/entities';
import { isRegistrationOpen } from '../participant/dashboard-data.ts';

type LookupStatus = 'pending' | 'error' | 'success';

export type RegistrationRouteState =
  | 'loading'
  | 'error'
  | 'existing'
  | 'missing'
  | 'closed'
  | 'ready';

export function getRegistrationRouteState({
  isAuthLoading,
  isAuthenticated,
  eventsStatus,
  registrationsStatus,
  selectedEvent,
  hasExistingRegistration,
  now,
}: {
  isAuthLoading: boolean;
  isAuthenticated: boolean;
  eventsStatus: LookupStatus;
  registrationsStatus: LookupStatus;
  selectedEvent: Pick<EventDto, 'status' | 'registrationOpensAt' | 'registrationClosesAt'> | null;
  hasExistingRegistration: boolean;
  now: number;
}): RegistrationRouteState {
  if (isAuthLoading || !isAuthenticated) return 'loading';
  if (hasExistingRegistration) return 'existing';
  if (eventsStatus === 'error' || registrationsStatus === 'error') return 'error';
  // Disabled queries can report isLoading=false before fetching; require success.
  if (eventsStatus !== 'success' || registrationsStatus !== 'success') return 'loading';
  if (!selectedEvent) return 'missing';
  return isRegistrationOpen(selectedEvent, now) ? 'ready' : 'closed';
}
