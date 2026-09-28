import assert from 'node:assert/strict';
import test from 'node:test';
import { getRegistrationGroup, isRegistrationOpen, formatRegistrationDeadline } from '../src/ui/pages/participant/dashboard-data.ts';

const now = Date.parse('2026-09-28T12:00:00Z');

test('ongoing and future events remain current, including checked-in participants', () => {
  assert.equal(getRegistrationGroup({ status: 'confirmed', attended: true, eventEndsAt: '2026-09-28T13:00:00Z' }, now), 'current');
  assert.equal(getRegistrationGroup({ status: 'waitlisted', eventEndsAt: '2026-10-01T12:00:00Z' }, now), 'current');
});

test('registrations move to past at the event end, regardless of admission status', () => {
  for (const status of ['confirmed', 'waitlisted']) {
    assert.equal(getRegistrationGroup({ status, eventEndsAt: '2026-09-28T12:00:00Z' }, now), 'past');
    assert.equal(getRegistrationGroup({ status, eventEndsAt: '2026-05-17T18:00:00+03:00' }, now), 'past');
  }
});

test('cancellations stay separate from both current and past registrations', () => {
  for (const status of ['cancelled_by_participant', 'cancelled_by_admin']) {
    for (const eventEndsAt of ['2026-01-01T12:00:00Z', '2027-01-01T12:00:00Z', null]) {
      assert.equal(getRegistrationGroup({ status, eventEndsAt }, now), 'cancelled');
    }
  }
});

test('unknown event end dates do not incorrectly archive a registration', () => {
  for (const eventEndsAt of [null, 'invalid']) {
    assert.equal(getRegistrationGroup({ status: 'confirmed', eventEndsAt }, now), 'current');
  }
});

test('open registration windows support absent bounds and reject expired or future windows', () => {
  const open = { status: 'open', registrationOpensAt: null, registrationClosesAt: null };
  assert.equal(isRegistrationOpen(open, now), true);
  assert.equal(isRegistrationOpen({ ...open, status: 'closed' }, now), false);
  assert.equal(isRegistrationOpen({ ...open, status: 'draft' }, now), false);
  assert.equal(isRegistrationOpen({ ...open, registrationOpensAt: '2026-09-29T00:00:00Z' }, now), false);
  assert.equal(isRegistrationOpen({ ...open, registrationClosesAt: '2026-09-28T11:59:59Z' }, now), false);
  assert.equal(isRegistrationOpen({ ...open, registrationClosesAt: '2026-09-28T12:00:00Z' }, now), true);
  assert.equal(isRegistrationOpen({ ...open, registrationClosesAt: 'invalid' }, now), false);
});

test('deadlines use Sofia time across the daylight saving boundary and handle absent dates', () => {
  assert.match(formatRegistrationDeadline('2026-10-10T20:59:00Z'), /10\.10\.2026.*23:59/);
  assert.match(formatRegistrationDeadline('2026-10-25T16:00:00Z'), /25\.10\.2026.*18:00/);
  assert.equal(formatRegistrationDeadline(null), 'Без обявен краен срок');
  assert.equal(formatRegistrationDeadline('invalid'), 'Без обявен краен срок');
});
