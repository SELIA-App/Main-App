import assert from 'node:assert/strict';
import test from 'node:test';
import { formatSofiaRelativeDateTime } from '../src/lib/datetime.ts';

// 26.10.2026 10:00 in Sofia (UTC+2 after the DST switch on 25.10)
const now = new Date('2026-10-26T08:00:00Z');

test('today shows only the Sofia time', () => {
  assert.equal(formatSofiaRelativeDateTime('2026-10-26T06:05:00Z', now), '08:05');
  // 00:30 Sofia is still today, though the UTC day is the previous one
  assert.equal(formatSofiaRelativeDateTime('2026-10-25T22:30:00Z', now), '00:30');
});

test('yesterday is spelled out, across the DST switch', () => {
  assert.equal(formatSofiaRelativeDateTime('2026-10-25T21:59:00Z', now), 'вчера 23:59');
  assert.equal(formatSofiaRelativeDateTime('2026-10-24T21:00:00Z', now), 'вчера 00:00');
});

test('older days show the date', () => {
  assert.equal(formatSofiaRelativeDateTime('2026-10-24T20:59:00Z', now), '24.10.2026 23:59');
  assert.equal(formatSofiaRelativeDateTime(null, now), '—');
});
