import assert from 'node:assert/strict';
import test from 'node:test';
import {
  closeExpandedTable,
  defaultSettings,
  openExpandedTable,
} from '../src/ui/lib/expandedParticipantTable.ts';
import { PARTICIPANT_COLUMNS, availableColumns } from '../src/ui/lib/participantColumns.ts';
import { compareColumnValues, toggleSort } from '../src/ui/lib/participantSorting.ts';
import {
  GROUPS,
  PARTICIPANTS_PATH,
  ROW_CODES,
  changeSettings,
  go,
  listFor,
  navigateSearch,
  participantsRouter,
  renderExpandedTable,
  searchOf,
  activeConfig,
} from './fixtures/expanded-participant-table.mjs';

const organizer = listFor(GROUPS.organizer);
const logistics = listFor(GROUPS.logistics);

const asc = (id) => ({ id, desc: false });
const desc = (id) => ({ id, desc: true });

/** The codes of the participants, in the order the expanded table lists them for `sorting`. */
const order = (sorting, extra = {}, list = organizer) =>
  renderExpandedTable({ v: 2, sorting: sorting.map(({ id, desc }) => (desc ? { id, desc } : { id })), ...activeConfig(extra) }, list).codes;

async function expandedRouter() {
  const router = await participantsRouter(`${PARTICIPANTS_PATH}?search=Мария&filter=confirmed`);
  await navigateSearch(router, openExpandedTable);
  return router;
}

const shown = (router, list = organizer) => renderExpandedTable(searchOf(router).expanded, list);

test('criteria apply in priority order, and reversing the priority reorders the rows', () => {
  assert.deepEqual(order([]), ROW_CODES);
  // „ПМГ Враца“ before „СМГ“; the participant without a school last.
  assert.deepEqual(order([asc('school')]), ['A02', 'A04', 'A01', 'A03', 'A05']);
  assert.deepEqual(order([desc('school'), asc('grade')]), ['A01', 'A03', 'A04', 'A02', 'A05']);
  assert.deepEqual(order([asc('grade'), desc('school')]), ['A01', 'A04', 'A02', 'A03', 'A05']);
});

test('changing a direction reverses the values but keeps empty values last', () => {
  assert.deepEqual(order([asc('grade')]), ['A01', 'A04', 'A02', 'A03', 'A05']);
  assert.deepEqual(order([desc('grade')]), ['A02', 'A04', 'A01', 'A03', 'A05']);
  assert.deepEqual(order([asc('email')]), ['A03', 'A02', 'A01', 'A04', 'A05']);
  assert.deepEqual(order([desc('email')]), ['A04', 'A01', 'A02', 'A03', 'A05']);
});

test('equal values keep the participant list order, and later criteria break ties', () => {
  assert.deepEqual(order([asc('role')]), ['A01', 'A02', 'A04', 'A03', 'A05']);
  assert.deepEqual(order([asc('role'), desc('grade')]), ['A02', 'A04', 'A01', 'A03', 'A05']);
  assert.deepEqual(order([asc('createdAt')]), ROW_CODES);
  // Both empty: the next criterion decides.
  assert.deepEqual(order([asc('rank'), asc('school')]), ['A01', 'A02', 'A04', 'A03', 'A05']);
});

test('each field type sorts by its meaning, not its raw text', () => {
  const byId = Object.fromEntries(PARTICIPANT_COLUMNS.map((column) => [column.id, column]));
  assert.ok(compareColumnValues(byId.code, 'A2', 'A10') < 0);
  assert.equal(compareColumnValues(byId.name, 'Иван', 'иван'), 0);
  assert.ok(compareColumnValues(byId.grade, 9, 11) < 0);
  assert.ok(compareColumnValues(byId.boardedAt, '2026-10-16T05:30:00Z', '2026-10-15T23:00:00+00:00') > 0);
  // Statuses follow the participant list: active registrations before cancelled ones.
  assert.ok(compareColumnValues(byId.status, 'waitlisted', 'cancelled_by_participant') < 0);
  assert.deepEqual(order([desc('status')]), ['A04', 'A01', 'A02', 'A03', 'A05']);
  assert.deepEqual(order([asc('laureate')]), ['A02', 'A03', 'A04', 'A05', 'A01']);
  assert.deepEqual(order([desc('laureate')]), ['A01', 'A02', 'A03', 'A04', 'A05']);
  // Sorting applies after search and filters, and to cancelled registrations included on request.
  assert.deepEqual(order([desc('grade')], { withCancelled: true }), ['A02', 'C02', 'A04', 'C01', 'A01', 'A03', 'A05']);
  assert.deepEqual(order([desc('grade')], { search: 'Враца' }), ['A02', 'A04']);
});

test('the ordering survives refresh, sharing and Back/Forward; reset clears it and closing keeps the simple table', async () => {
  const router = await expandedRouter();
  const { expanded: _, ...simple } = searchOf(router);
  await changeSettings(router, organizer, (settings) => ({ ...settings, sorting: [asc('school')] }));
  await changeSettings(router, organizer, (settings) => ({ ...settings, sorting: [...settings.sorting, desc('grade')] }));
  await changeSettings(router, organizer, (settings) => ({ ...settings, sorting: [...settings.sorting].reverse() }));

  assert.deepEqual(searchOf(router).expanded, { v: 2, sorting: [{ id: 'grade', desc: true }, { id: 'school' }] });
  assert.deepEqual(shown(router).codes, ['A02', 'A04', 'A01', 'A03', 'A05']);
  assert.deepEqual(shown(await participantsRouter(router.state.location.href)).codes, ['A02', 'A04', 'A01', 'A03', 'A05']);

  await go(router, 'back');
  assert.deepEqual(shown(router).settings.sorting, [asc('school'), desc('grade')]);
  await go(router, 'back');
  assert.deepEqual(shown(router).codes, ['A02', 'A04', 'A01', 'A03', 'A05']);
  await go(router, 'back');
  assert.deepEqual(shown(router).codes, ROW_CODES);
  await go(router, 'forward');
  await go(router, 'forward');
  await go(router, 'forward');
  assert.deepEqual(shown(router).settings.sorting, [desc('grade'), asc('school')]);

  await changeSettings(router, organizer, () => defaultSettings(availableColumns(GROUPS.organizer)));
  assert.deepEqual(searchOf(router).expanded, { v: 2 });
  await changeSettings(router, organizer, (settings) => ({ ...settings, sorting: [desc('grade')] }));
  await navigateSearch(router, closeExpandedTable);
  assert.deepEqual(searchOf(router), simple);
  await navigateSearch(router, openExpandedTable);
  assert.deepEqual(shown(router).codes, ROW_CODES);
});

test('unavailable, unknown or malformed sort criteria are left out with a notice', () => {
  const table = renderExpandedTable({
    v: 2,
    sorting: [{ id: 'email', desc: true }, { id: 'bogus' }, { id: 'school', desc: 'yes' }, 'grade', { id: 'bus' }, { id: 'bus', desc: true }, { id: 'code', desc: true }],
  }, logistics);
  assert.deepEqual(table.settings.sorting, [asc('bus'), desc('code')]);
  assert.deepEqual(table.codes, ['A03', 'A01', 'A05', 'A04', 'A02']);
  assert.deepEqual(table.notices, [
    'info: Подреждането по „Имейл“ е пропуснато: тези полета не са достъпни с вашите права.',
    'info: Подреждането по непознати полета е пропуснато: „bogus“.',
    'info: Част от подреждането не може да бъде възстановено.',
  ]);

  const unreadable = renderExpandedTable({ v: 2, sorting: 'grade' }, organizer);
  assert.deepEqual(unreadable.codes, ROW_CODES);
  assert.deepEqual(unreadable.notices, ['info: Част от подреждането не може да бъде възстановено.']);
});

test('pressing a column header sorts by it, then reverses, then clears; with Shift it joins the ordering', async () => {
  const router = await expandedRouter();
  const press = (id, shift = false) =>
    changeSettings(router, organizer, (settings) => ({ ...settings, sorting: toggleSort(settings.sorting, id, shift) }));

  await press('grade');
  assert.deepEqual(shown(router).codes, ['A01', 'A04', 'A02', 'A03', 'A05']);
  await press('grade');
  assert.deepEqual(shown(router).codes, ['A02', 'A04', 'A01', 'A03', 'A05']);
  await press('grade');
  assert.deepEqual(shown(router).codes, ROW_CODES);
  assert.deepEqual(searchOf(router).expanded, { v: 2 });

  await press('school');
  await press('grade', true);
  assert.deepEqual(shown(router).settings.sorting, [asc('school'), asc('grade')]);
  assert.deepEqual(shown(router).codes, ['A04', 'A02', 'A01', 'A03', 'A05']);
  // Reversing or clearing one criterion keeps the others and their priority.
  await press('school');
  assert.deepEqual(shown(router).settings.sorting, [desc('school'), asc('grade')]);
  await press('school');
  assert.deepEqual(shown(router).settings.sorting, [asc('grade')]);
  // A plain press on another column replaces the ordering.
  await press('school', true);
  await press('email');
  assert.deepEqual(shown(router).settings.sorting, [asc('email')]);
  // Each press is one Back step.
  await go(router, 'back');
  assert.deepEqual(shown(router).settings.sorting, [asc('grade'), asc('school')]);
});
