import assert from 'node:assert/strict';
import test from 'node:test';
import { QueryClient, QueryObserver } from '@tanstack/react-query';
import { getRegistrationRouteState } from '../src/ui/pages/register/registrationRouteState.ts';

const now = Date.parse('2026-10-11T12:00:00Z');
const event = {
  status: 'open',
  registrationOpensAt: '2026-10-01T00:00:00Z',
  registrationClosesAt: '2026-10-31T23:59:59Z',
};
const ready = {
  isAuthLoading: false,
  isAuthenticated: true,
  eventsStatus: 'success',
  registrationsStatus: 'success',
  selectedEvent: event,
  hasExistingRegistration: false,
  now,
};

test('waits during initial auth restoration and the Logto callback', () => {
  assert.equal(getRegistrationRouteState({
    ...ready,
    isAuthLoading: true,
    isAuthenticated: false,
    eventsStatus: 'pending',
    registrationsStatus: 'pending',
    selectedEvent: null,
  }), 'loading');
});

test('does not call an unfetched event missing', () => {
  const observer = new QueryObserver(new QueryClient(), {
    queryKey: ['registration-route-disabled'],
    queryFn: async () => [],
    enabled: false,
  });
  const disabledQuery = observer.getCurrentResult();
  assert.equal(disabledQuery.isLoading, false);
  assert.equal(disabledQuery.status, 'pending');

  assert.equal(getRegistrationRouteState({
    ...ready,
    eventsStatus: disabledQuery.status,
    registrationsStatus: disabledQuery.status,
    selectedEvent: null,
  }), 'loading');
  assert.equal(getRegistrationRouteState({
    ...ready,
    registrationsStatus: 'pending',
  }), 'loading');
});

test('only opens the wizard after both lookups succeed', () => {
  assert.equal(getRegistrationRouteState(ready), 'ready');
  assert.equal(getRegistrationRouteState({
    ...ready,
    selectedEvent: { status: 'open', registrationOpensAt: null, registrationClosesAt: null },
  }), 'ready');
});

test('redirects an existing registration to its detail even after sign-up closes', () => {
  assert.equal(getRegistrationRouteState({
    ...ready,
    selectedEvent: { ...event, status: 'closed' },
    hasExistingRegistration: true,
  }), 'existing');
  assert.equal(getRegistrationRouteState({
    ...ready,
    eventsStatus: 'error',
    hasExistingRegistration: true,
  }), 'existing');
});

test('distinguishes missing and closed events after successful lookups', () => {
  assert.equal(getRegistrationRouteState({ ...ready, selectedEvent: null }), 'missing');
  assert.equal(getRegistrationRouteState({
    ...ready,
    selectedEvent: { ...event, registrationClosesAt: '2026-10-10T23:59:59Z' },
  }), 'closed');
});

test('shows a retryable error instead of treating a failed lookup as missing', () => {
  assert.equal(getRegistrationRouteState({
    ...ready,
    eventsStatus: 'error',
    selectedEvent: null,
  }), 'error');
  assert.equal(getRegistrationRouteState({
    ...ready,
    registrationsStatus: 'error',
  }), 'error');
});
