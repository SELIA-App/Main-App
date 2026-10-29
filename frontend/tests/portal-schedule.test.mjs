import assert from 'node:assert/strict';
import test from 'node:test';
import {
  formatPortalDay,
  portalDayHeading,
  portalTimeRange,
} from '../src/ui/pages/participant/portal-schedule.ts';

test('a labelled day reads "Ден 1 · петък, 13 ноември", an unlabelled one is the date only', () => {
  assert.equal(formatPortalDay('2026-11-13'), 'петък, 13 ноември');
  assert.equal(portalDayHeading({ date: '2026-11-13', label: 'Ден 1' }), 'Ден 1 · петък, 13 ноември');
  assert.equal(portalDayHeading({ date: '2026-11-13', label: null }), 'петък, 13 ноември');
});

test('times: range, start only, or "Без час"', () => {
  assert.equal(portalTimeRange({ startTime: '10:00', endTime: '11:30' }), '10:00–11:30');
  assert.equal(portalTimeRange({ startTime: '10:00', endTime: null }), '10:00');
  assert.equal(portalTimeRange({ startTime: null, endTime: null }), 'Без час');
});
