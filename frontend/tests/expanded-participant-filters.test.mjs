import assert from 'node:assert/strict';
import test from 'node:test';
import {
  closeExpandedTable,
  defaultSettings,
  needsCancelledRegistrations,
  openExpandedTable,
  setColumnShown,
} from '../src/ui/lib/expandedParticipantTable.ts';
import { availableColumns } from '../src/ui/lib/participantColumns.ts';
import {
  QUICK_FILTERS,
  availableQuickFilters,
  describeFilterNode,
  hasQuickFilter,
  toggleQuickFilter,
} from '../src/ui/lib/participantFilters.ts';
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
  ACTIVE,
} from './fixtures/expanded-participant-table.mjs';

const organizer = listFor(GROUPS.organizer);
const logistics = listFor(GROUPS.logistics);

const and = (...items) => ({ join: 'and', items });
const or = (...items) => ({ join: 'or', items });
const where = (field, op, value) => (value === undefined ? { field, op } : { field, op, value });

/** The codes of the participants the expanded table lists for `config`. */
const codes = (config, list = organizer) => renderExpandedTable({ v: 2, ...activeConfig(config) }, list).codes;

async function expandedRouter() {
  const router = await participantsRouter(`${PARTICIPANTS_PATH}?search=Мария&filter=confirmed`);
  await navigateSearch(router, openExpandedTable);
  return router;
}

const shown = (router, list = organizer) => renderExpandedTable(searchOf(router).expanded, list);

test('nested AND/OR conditions select exactly the matching participants', () => {
  assert.deepEqual(codes({}), ROW_CODES);
  assert.deepEqual(
    codes({
      filters: and(
        where('transport', 'anyOf', ['organized_sofia', 'organized_plovdiv']),
        or(where('grade', 'between', { from: 9 }), where('role', 'anyOf', ['teacher'])),
      ),
    }),
    ['A03', 'A04'],
  );
  assert.deepEqual(
    codes({
      filters: or(
        and(where('school', 'contains', 'смг'), where('grade', 'between', { to: 6 })),
        where('email', 'equals', 'IVAN@example.com'),
      ),
    }),
    ['A01', 'A02'],
  );
  assert.deepEqual(
    codes({ filters: and(where('grade', 'between', { from: 7, to: 10 }), where('status', 'anyOf', ['confirmed'])) }),
    [],
  );
  assert.deepEqual(codes({ filters: and(where('rank', 'equals', 2)) }), ['A02']);
  assert.deepEqual(codes({ filters: and(where('laureate', 'isTrue')) }), ['A01']);
});

test('empty and not-empty match missing values, which no other condition matches', () => {
  assert.deepEqual(codes({ filters: and(where('grade', 'empty')) }), ['A03', 'A05']);
  assert.deepEqual(codes({ filters: and(where('grade', 'notEmpty')) }), ['A01', 'A02', 'A04']);
  assert.deepEqual(codes({ filters: and(where('email', 'empty')) }), ['A05']);
  assert.deepEqual(codes({ filters: and(where('school', 'notEmpty')) }), ['A01', 'A02', 'A03', 'A04']);
  assert.deepEqual(codes({ filters: and(where('transport', 'empty')) }), ['A05']);
  assert.deepEqual(codes({ filters: or(where('grade', 'between', { to: 100 }), where('diet', 'anyOf', ['vegetarian', 'omnivore'])) }), ['A01', 'A02', 'A04']);
});

test('filters may target available fields that are not shown', () => {
  const table = renderExpandedTable({ v: 2, filters: and(where('email', 'contains', 'ivan')) }, organizer);
  assert.ok(!table.headers.includes('Имейл'));
  assert.deepEqual(table.codes, ['A02']);
  assert.deepEqual(codes({ filters: and(where('birthdate', 'between', { from: '2013-01-01', to: '2013-12-31' })) }), ['A01']);
  // 05:30 UTC is the morning of 16 October in Sofia.
  assert.deepEqual(codes({ filters: and(where('boardedAt', 'between', { from: '2026-10-16', to: '2026-10-16' })) }), ['A01']);
  assert.deepEqual(codes({ filters: and(where('boardedAt', 'between', { to: '2026-10-15' })) }), []);
});

test('the search covers the shown columns as displayed, and follows column visibility', () => {
  assert.deepEqual(codes({ search: 'Враца' }), ['A02', 'A04']);
  assert.deepEqual(codes({ search: 'смг  СОФИЯ' }), ['A01', 'A03']);
  assert.deepEqual(codes({ search: 'Пловдив' }), ['A04']);
  // E-mail addresses are not shown by default.
  assert.deepEqual(codes({ search: 'ivan' }), []);
  const columns = defaultSettings(availableColumns(GROUPS.organizer)).columns;
  assert.deepEqual(codes({ search: 'ivan', columns: [...columns, 'email'] }), ['A02']);
  assert.deepEqual(codes({ search: 'смг', columns: columns.filter((id) => id !== 'school') }), []);
  // The search and the filters both apply.
  assert.deepEqual(codes({ search: 'Враца', filters: and(where('grade', 'between', { from: 10 })) }), ['A02']);
});

test('the table starts without the cancelled registrations, and lists them once the status filter lets them through', () => {
  const start = renderExpandedTable({ v: 2 }, organizer);
  assert.deepEqual(start.codes, ROW_CODES);
  assert.deepEqual(start.settings.filters, and(ACTIVE));
  assert.equal(needsCancelledRegistrations(start.settings, GROUPS.organizer), false);

  assert.deepEqual(codes({ withCancelled: true }), [...ROW_CODES, 'C01', 'C02']);
  assert.deepEqual(codes({ withCancelled: true, filters: and(where('status', 'anyOf', ['cancelled_by_admin'])) }), ['C02']);
  assert.deepEqual(codes({ withCancelled: true, filters: and(where('cancellationReason', 'contains', 'двойна')) }), ['C02']);
  assert.deepEqual(codes({ withCancelled: true, search: 'Отказ' }), ['C01', 'C02']);

  // Loaded only when the status conditions may let them through.
  const needs = (filters) => needsCancelledRegistrations({ ...start.settings, filters }, GROUPS.organizer);
  assert.equal(needs(and(where('status', 'anyOf', ['confirmed']))), false);
  assert.equal(needs(and(where('grade', 'notEmpty'), or(where('status', 'anyOf', ['confirmed']), where('status', 'empty')))), false);
  assert.equal(needs(or(where('status', 'anyOf', ['confirmed']), where('grade', 'notEmpty'))), true);
  assert.equal(needs(and(where('status', 'anyOf', ['confirmed', 'cancelled_by_participant']))), true);
  assert.equal(needs(and()), true);

  // A shared link cannot widen the rows: the list is never asked for cancelled ones.
  const forLogistics = renderExpandedTable({ v: 2, filters: and() }, logistics);
  assert.deepEqual(forLogistics.codes, ROW_CODES);
  assert.equal(needsCancelledRegistrations(forLogistics.settings, GROUPS.logistics), false);
});

test('a version 1 link keeps leaving the cancelled registrations out unless it included them', () => {
  const v1 = (config, list = organizer) => renderExpandedTable({ v: 1, ...config }, list);
  assert.deepEqual(v1({}).settings.filters, and(ACTIVE));
  assert.deepEqual(v1({}).notices, []);
  const graded = v1({ filters: or(where('grade', 'between', { from: 10 }), where('status', 'anyOf', ['cancelled_by_admin'])) });
  assert.deepEqual(graded.settings.filters, and(ACTIVE, or(where('grade', 'between', { from: 10 }), where('status', 'anyOf', ['cancelled_by_admin']))));
  assert.deepEqual(graded.codes, ['A02']);
  assert.deepEqual(v1({ includeCancelled: true }).codes, [...ROW_CODES, 'C01', 'C02']);
  assert.deepEqual(v1({ includeCancelled: true }).settings.filters, and());
  assert.deepEqual(v1({ includeCancelled: true, filters: and(where('status', 'anyOf', ['cancelled_by_admin'])) }).codes, ['C02']);

  const forLogistics = v1({ includeCancelled: true }, logistics);
  assert.deepEqual(forLogistics.codes, ROW_CODES);
  assert.deepEqual(forLogistics.notices, ['warning: Отказаните регистрации не са включени: нямате право да ги виждате.']);
  assert.deepEqual(v1({ includeCancelled: 'yes' }).notices, ['info: Изборът дали да се включат отказаните регистрации не може да бъде възстановен.']);
  assert.deepEqual(v1({ includeCancelled: 'yes' }).settings.filters, and(ACTIVE));
});

test('search, filters and cancelled registrations survive sharing, refresh and Back/Forward apart from the simple table', async () => {
  const router = await expandedRouter();
  const { expanded: _, ...simple } = searchOf(router);
  await changeSettings(router, organizer, (settings) => ({ ...settings, search: 'Враца' }));
  await changeSettings(router, organizer, (settings) => ({
    ...settings,
    filters: and(ACTIVE, or(where('grade', 'between', { from: 10 }), where('status', 'anyOf', ['cancelled_by_admin']))),
  }));
  // Removing the starting condition lets the cancelled registrations through.
  await changeSettings(router, organizer, (settings) => ({ ...settings, filters: and(...settings.filters.items.slice(1)) }));

  assert.deepEqual(shown(router).codes, ['A02', 'C02']);
  const { expanded, ...rest } = searchOf(router);
  assert.deepEqual(rest, simple);
  assert.deepEqual(expanded, {
    v: 2,
    search: 'Враца',
    filters: and(or(where('grade', 'between', { from: 10 }), where('status', 'anyOf', ['cancelled_by_admin']))),
  });

  const shared = await participantsRouter(router.state.location.href);
  assert.deepEqual(shown(shared).codes, ['A02', 'C02']);

  await go(router, 'back');
  assert.deepEqual(shown(router).codes, ['A02']);
  await go(router, 'back');
  assert.deepEqual(shown(router).codes, ['A02', 'A04']);
  await go(router, 'back');
  assert.deepEqual(shown(router).codes, ROW_CODES);
  await go(router, 'forward');
  await go(router, 'forward');
  await go(router, 'forward');
  assert.deepEqual(shown(router).codes, ['A02', 'C02']);

  await navigateSearch(router, closeExpandedTable);
  assert.deepEqual(searchOf(router), simple);
  await navigateSearch(router, openExpandedTable);
  assert.deepEqual(shown(router).codes, ROW_CODES);
});

test('reset clears the search and the filters and leaves the cancelled registrations out again', async () => {
  const router = await expandedRouter();
  await changeSettings(router, organizer, (settings) => ({
    ...setColumnShown(settings, 'email', true),
    search: 'смг',
    filters: and(where('grade', 'notEmpty')),
  }));
  assert.deepEqual(shown(router).codes, ['A01', 'C01']);
  await changeSettings(router, organizer, () => defaultSettings(availableColumns(GROUPS.organizer)));
  assert.deepEqual(searchOf(router).expanded, { v: 2 });
  assert.deepEqual(shown(router).codes, ROW_CODES);
});

test('only complete conditions are written to the URL', async () => {
  const router = await expandedRouter();
  await changeSettings(router, organizer, (settings) => ({
    ...settings,
    search: '   ',
    filters: and(where('email', 'contains', ''), or(where('role', 'anyOf', [])), where('grade', 'between', { from: 9 })),
  }));
  assert.deepEqual(searchOf(router).expanded, { v: 2, filters: and(where('grade', 'between', { from: 9 })) });
});

test('unavailable or invalid filter settings are left out with a warning, never applied wider', () => {
  const config = {
    v: 2,
    search: 42,
    filters: and(
      where('transport', 'anyOf', ['organized_sofia']),
      where('email', 'contains', '@'),
      where('bogus', 'equals', 'x'),
      where('grade', 'contains', '9'),
      where('role', 'anyOf', ['pilot']),
      or(where('accommodation', 'anyOf', ['organized']), where('bus', 'notEmpty')),
      and(and(and(where('grade', 'empty')))),
    ),
  };
  const table = renderExpandedTable(config, logistics);
  assert.deepEqual(table.settings.filters, and(where('transport', 'anyOf', ['organized_sofia']), or(where('bus', 'notEmpty'))));
  assert.deepEqual(table.codes, ['A01', 'A03']);
  assert.equal(table.settings.search, '');
  assert.deepEqual(table.notices, [
    'warning: Търсенето от адреса не може да бъде възстановено и не е приложено.',
    'warning: Условията за „Имейл“, „Настаняване“ не са приложени, защото тези полета не са достъпни с вашите права. Списъкът може да се различава от споделения.',
    'warning: Условията за непознати полета не са приложени: „bogus“.',
    'warning: Част от условията на филтъра са невалидни и не са приложени.',
  ]);

  const unreadable = renderExpandedTable({ v: 2, filters: 'grade>5' }, organizer);
  assert.deepEqual(unreadable.codes, ROW_CODES);
  assert.deepEqual(unreadable.notices, ['warning: Част от условията на филтъра са невалидни и не са приложени.']);
});

test('active conditions read as short phrases', () => {
  const available = availableColumns(GROUPS.organizer);
  assert.equal(describeFilterNode(where('grade', 'between', { from: 9, to: 11 }), available), 'Клас е в границите от 9 до 11');
  assert.equal(describeFilterNode(where('email', 'empty'), available), 'Имейл не е попълнено');
  assert.equal(
    describeFilterNode(or(where('role', 'anyOf', ['teacher', 'chaperone']), where('school', 'contains', 'СМГ')), available),
    '(Роля е някое от Учител, Придружител или Училище съдържа „СМГ“)',
  );
  assert.equal(
    describeFilterNode(where('birthdate', 'between', { from: '2013-01-01' }), available),
    'Дата на раждане е в границите от 01.01.2013',
  );
});

test('a quick filter adds its condition beside the others and removes only its own', () => {
  const arrived = QUICK_FILTERS.find((quick) => quick.id === 'arrived');
  const grade = where('grade', 'notEmpty');

  const added = toggleQuickFilter(and(ACTIVE, grade), arrived);
  assert.deepEqual(added, and(ACTIVE, grade, where('arrived', 'isTrue')));
  assert.equal(hasQuickFilter(added, arrived), true);
  assert.deepEqual(codes({ withCancelled: true, filters: added }), ['A01']);
  assert.deepEqual(toggleQuickFilter(added, arrived), and(ACTIVE, grade));

  // Under „Поне едно условие“ the others keep together and the quick filter narrows them.
  const either = or(grade, where('role', 'anyOf', ['teacher']));
  assert.deepEqual(toggleQuickFilter(either, arrived), and(either, where('arrived', 'isTrue')));
  assert.deepEqual(toggleQuickFilter(and(), arrived), and(where('arrived', 'isTrue')));

  // Offered only to those who may filter by the field.
  assert.deepEqual(availableQuickFilters(availableColumns(GROUPS.organizer)).map((quick) => quick.id), ['arrived']);
  assert.deepEqual(availableQuickFilters(availableColumns(GROUPS.logistics)), []);
});
