import assert from 'node:assert/strict';
import test from 'node:test';
import {
  closeExpandedTable,
  expandedTableConfig,
  defaultSettings,
  openExpandedTable,
} from '../src/ui/lib/expandedParticipantTable.ts';
import { availableColumns } from '../src/ui/lib/participantColumns.ts';
import { pinnedGroupLines, pinnedPushes, toggleCollapsed } from '../src/ui/lib/participantGrouping.ts';
import {
  GROUPS,
  PARTICIPANTS_PATH,
  changeSettings,
  go,
  listFor,
  navigateSearch,
  participantsRouter,
  renderExpandedTable,
  rows,
  searchOf,
  activeConfig,
} from './fixtures/expanded-participant-table.mjs';

const organizer = listFor(GROUPS.organizer);
const logistics = listFor(GROUPS.logistics);
const DEFAULT_COLUMNS = defaultSettings(availableColumns(GROUPS.organizer)).columns;
const WITH_ARRIVED = [...DEFAULT_COLUMNS, 'arrived'];

const view = (config, list = organizer) => renderExpandedTable({ v: 2, ...activeConfig(config) }, list);

async function expandedRouter() {
  const router = await participantsRouter(`${PARTICIPANTS_PATH}?search=Мария&filter=confirmed`);
  await navigateSearch(router, openExpandedTable);
  return router;
}

const shown = (router, list = organizer) => renderExpandedTable(searchOf(router).expanded, list);

test('participants are grouped by a field, with counts and „Да“ totals per group and overall', () => {
  const table = view({ grouping: ['school'], columns: WITH_ARRIVED });
  assert.deepEqual(table.lines, [
    '- Училище: ПМГ Враца, Враца · 2 · Дошъл на място: 0',
    '  A02',
    '  A04',
    '- Училище: СМГ, София · 2 · Дошъл на място: 1',
    '  A01',
    '  A03',
    '- Училище: не е попълнено · 1 · Дошъл на място: 0',
    '  A05',
  ]);
  assert.equal(table.total, 'Общо: 5 · Дошъл на място: 1');
  // Grades are labels: grouped by, never totalled.
  assert.ok(!('grade' in table.groups[0].sums));
  assert.ok(!('rank' in table.groups[0].sums));
});

test('nested levels group within their parent groups, and reordering the levels regroups', () => {
  // A group with a single inner group shares one heading with it.
  assert.deepEqual(view({ grouping: ['school', 'role'] }).lines, [
    '- Училище: ПМГ Враца, Враца · Роля: Ученик · 2',
    '  A02',
    '  A04',
    '- Училище: СМГ, София · 2',
    '  - Роля: Ученик · 1',
    '    A01',
    '  - Роля: Учител · 1',
    '    A03',
    '- Училище: не е попълнено · Роля: Придружител · 1',
    '  A05',
  ]);
  assert.deepEqual(view({ grouping: ['role', 'school'] }).lines, [
    '- Роля: Ученик · 3',
    '  - Училище: ПМГ Враца, Враца · 2',
    '    A02',
    '    A04',
    '  - Училище: СМГ, София · 1',
    '    A01',
    '- Роля: Учител · Училище: СМГ, София · 1',
    '  A03',
    // An inner group with no value adds nothing to the shared heading.
    '- Роля: Придружител · 1',
    '  A05',
  ]);
  // Groups of numbers follow their values; the empty group comes last.
  assert.deepEqual(view({ grouping: ['grade'] }).lines.filter((line) => line.startsWith('-')), [
    '- Клас: 6 · 1', '- Клас: 9 · 1', '- Клас: 11 · 1', '- Клас: не е попълнено · 2',
  ]);
});

test('sorting orders the rows within groups, and the groups when it sorts by the grouping field', () => {
  assert.deepEqual(view({ grouping: ['school'], sorting: [{ id: 'grade' }] }).lines, [
    '- Училище: ПМГ Враца, Враца · 2', '  A04', '  A02',
    '- Училище: СМГ, София · 2', '  A01', '  A03',
    '- Училище: не е попълнено · 1', '  A05',
  ]);
  assert.deepEqual(view({ grouping: ['school'], sorting: [{ id: 'school', desc: true }, { id: 'grade', desc: true }] }).lines, [
    '- Училище: СМГ, София · 2', '  A01', '  A03',
    '- Училище: ПМГ Враца, Враца · 2', '  A02', '  A04',
    '- Училище: не е попълнено · 1', '  A05',
  ]);
});

test('search and filters decide group membership and totals', () => {
  const filtered = view({
    grouping: ['school'],
    columns: WITH_ARRIVED,
    filters: { join: 'and', items: [{ field: 'grade', op: 'notEmpty' }] },
  });
  assert.deepEqual(filtered.lines, [
    '- Училище: ПМГ Враца, Враца · 2 · Дошъл на място: 0', '  A02', '  A04',
    '- Училище: СМГ, София · 1 · Дошъл на място: 1', '  A01',
  ]);
  assert.equal(filtered.total, 'Общо: 3 · Дошъл на място: 1');
  assert.deepEqual(view({ grouping: ['school'], search: 'Враца' }).lines, ['- Училище: ПМГ Враца, Враца · 2', '  A02', '  A04']);
  assert.deepEqual(view({ grouping: ['status'], withCancelled: true }).lines.filter((line) => line.startsWith('-')), [
    '- Статус: Потвърдена · 4',
    '- Статус: В изчакване · 1',
    '- Статус: Отказана от участника · 1',
    '- Статус: Отказана от администратор · 1',
  ]);
});

test('collapsing hides a group\'s rows but not its count, the totals or the listed participants', () => {
  const table = view({ grouping: ['school', 'role'], collapsed: [['school-smg'], ['school-pmg', 'student']], columns: WITH_ARRIVED });
  assert.deepEqual(table.lines, [
    '+ Училище: ПМГ Враца, Враца · Роля: Ученик · 2 · Дошъл на място: 0',
    '+ Училище: СМГ, София · 2 · Дошъл на място: 1',
    '- Училище: не е попълнено · Роля: Придружител · 1 · Дошъл на място: 0',
    '  A05',
  ]);
  assert.equal(table.total, 'Общо: 5 · Дошъл на място: 1');
  assert.deepEqual(table.codes, ['A01', 'A02', 'A03', 'A04', 'A05']);
});

test('grouping and collapsed groups survive sharing, refresh and Back/Forward; reset and closing restore defaults', async () => {
  const router = await expandedRouter();
  const { expanded: _, ...simple } = searchOf(router);
  await changeSettings(router, organizer, (settings) => ({ ...settings, grouping: ['school'] }));
  await changeSettings(router, organizer, (settings) => ({ ...settings, collapsed: toggleCollapsed(settings.collapsed, ['school-smg']) }));
  await changeSettings(router, organizer, (settings) => ({ ...settings, grouping: ['school', 'role'] }));
  await changeSettings(router, organizer, (settings) => ({ ...settings, collapsed: toggleCollapsed(settings.collapsed, [null]) }));

  const expected = shown(router).lines;
  assert.deepEqual(searchOf(router).expanded, { v: 2, grouping: ['school', 'role'], collapsed: [['school-smg'], [null]] });
  assert.deepEqual(expected.filter((line) => !line.startsWith(' ')), [
    '- Училище: ПМГ Враца, Враца · Роля: Ученик · 2', '+ Училище: СМГ, София · 2', '+ Училище: не е попълнено · Роля: Придружител · 1',
  ]);
  assert.deepEqual(shown(await participantsRouter(router.state.location.href)).lines, expected);

  await go(router, 'back');
  assert.deepEqual(shown(router).settings.collapsed, [['school-smg']]);
  await go(router, 'back');
  assert.deepEqual(shown(router).lines, ['- Училище: ПМГ Враца, Враца · 2', '  A02', '  A04', '+ Училище: СМГ, София · 2', '- Училище: не е попълнено · 1', '  A05']);
  await go(router, 'back');
  await go(router, 'back');
  assert.deepEqual(shown(router).lines, ['A01', 'A02', 'A03', 'A04', 'A05']);
  for (let step = 0; step < 4; step++) await go(router, 'forward');
  assert.deepEqual(shown(router).lines, expected);

  await changeSettings(router, organizer, () => defaultSettings(availableColumns(GROUPS.organizer)));
  assert.deepEqual(searchOf(router).expanded, { v: 2 });
  await changeSettings(router, organizer, (settings) => ({ ...settings, grouping: ['role'] }));
  await navigateSearch(router, closeExpandedTable);
  assert.deepEqual(searchOf(router), simple);
  await navigateSearch(router, openExpandedTable);
  assert.deepEqual(shown(router).settings.grouping, []);
});

test('unavailable or invalid grouping is left out with a warning, and collapsed groups that no longer fit are expanded', () => {
  const table = view({
    grouping: ['school', 'travelGroup', 'bogus', 'name', 'school', 'bus'],
    collapsed: [['school-smg']],
  }, logistics);
  assert.deepEqual(table.settings.grouping, ['school', 'bus']);
  assert.deepEqual(table.settings.collapsed, []);
  assert.deepEqual(table.notices, [
    'warning: Групирането по „Пътуваща група“ не е приложено, защото тези полета не са достъпни с вашите права.',
    'warning: Групирането по непознати полета не е приложено: „bogus“.',
    'warning: Част от групирането не може да бъде възстановено.',
    'info: Свитите групи не могат да бъдат възстановени. Всички групи са разгънати.',
  ]);

  const tooDeep = view({ grouping: ['school'], collapsed: [['school-smg'], ['school-smg', 'student'], 'СМГ'] });
  assert.deepEqual(tooDeep.settings.collapsed, []);
  assert.deepEqual(tooDeep.notices, ['info: Свитите групи не могат да бъдат възстановени. Всички групи са разгънати.']);

  // A collapsed group that the latest data no longer has is simply not shown.
  assert.deepEqual(view({ grouping: ['school'], collapsed: [['Закрито училище']] }).notices, []);
});

test('table grouping only reads the participant list', () => {
  const freeze = (value) => {
    if (value && typeof value === 'object') {
      Object.values(value).forEach(freeze);
      Object.freeze(value);
    }
    return value;
  };
  const before = structuredClone(rows);
  const frozen = freeze(listFor(GROUPS.organizer));
  const table = view({ grouping: ['travelGroup', 'school'], collapsed: [['СМГ']], sorting: [{ id: 'grade', desc: true }] }, frozen);
  assert.deepEqual(table.lines.filter((line) => !line.startsWith(' ')), [
    '+ Пътуваща група: СМГ · Училище: СМГ, София · 2', '- Пътуваща група: не е попълнено · 3',
  ]);
  assert.deepEqual(rows, before);
  assert.deepEqual(frozen.participants.map((row) => row.accommodation.travelGroup?.id ?? null), ['tg-smg', null, 'tg-smg', null, null]);
  assert.deepEqual(frozen.participants.map((row) => row.admin.participantGroupId), [null, null, null, null, null]);
});

test('the headings of the groups scrolled through stay under the table header, one slot per level', () => {
  const group = (depth) => ({ kind: 'group', group: { depth }, chain: [{ depth }], collapsed: false });
  const row = { kind: 'row' };
  // Two outer groups, the first with two inner groups; every line 40px tall.
  const lines = [group(0), group(1), row, row, group(1), row, group(0), group(1), row];
  const starts = lines.map((_, index) => index * 40);
  const pinned = (offset) => pinnedGroupLines(lines, starts, offset, 40);

  assert.deepEqual(pinned(0), []);
  assert.deepEqual(pinned(10), [0, 1]);
  // The next inner heading takes the inner slot once it reaches it.
  assert.deepEqual(pinned(110), [0, 1]);
  assert.deepEqual(pinned(130), [0, 4]);
  // A new outer group replaces the whole stack.
  assert.deepEqual(pinned(235), [0, 4]);
  assert.deepEqual(pinned(245), [6, 7]);
});

test('schools of the same name are separate groups, told apart by their settlement', () => {
  const school = (id, settlement) => ({ id, name: 'ОУ „Христо Ботев“', settlement });
  const participants = rows.slice(0, 3).map((row, index) => ({
    ...row,
    basics: { ...row.basics, school: index === 1 ? school('school-vidin', 'Видин') : school('school-ruse', 'Русе') },
  }));
  assert.deepEqual(view({ grouping: ['school'] }, listFor(GROUPS.organizer, participants)).lines, [
    '- Училище: ОУ „Христо Ботев“, Видин · 1', '  A02',
    '- Училище: ОУ „Христо Ботев“, Русе · 2', '  A01', '  A03',
  ]);
});

test('a shared heading takes the slot of its outermost group, and the next level pins under it', () => {
  const heading = (...depths) => ({ kind: 'group', group: { depth: depths.at(-1) }, chain: depths.map((depth) => ({ depth })), collapsed: false });
  const row = { kind: 'row' };
  const lines = [heading(0, 1), heading(2), row, heading(2), row];
  const starts = lines.map((_, index) => index * 40);
  assert.deepEqual(pinnedGroupLines(lines, starts, 10, 40), [0, 1]);
  assert.deepEqual(pinnedGroupLines(lines, starts, 90, 40), [0, 3]);
});

test('an arriving heading pushes the pinned one it replaces up, inner headings first', () => {
  const group = (depth) => ({ kind: 'group', group: { depth }, chain: [{ depth }], collapsed: false });
  const row = { kind: 'row' };
  const lines = [group(0), group(1), row, row, group(0), row];
  const starts = lines.map((_, index) => index * 40);
  const pushes = (offset) => pinnedPushes(lines, starts, offset, 40, pinnedGroupLines(lines, starts, offset, 40));
  assert.deepEqual(pushes(50), [0, 0]);
  // The next outer heading (at 160) reaches the inner slot's bottom: the inner heading goes first…
  assert.deepEqual(pushes(100), [0, -20]);
  // …then the outer one, with the inner one still under it.
  assert.deepEqual(pushes(140), [-20, -60]);
});

test('a level can order its groups by participant count, keeping value order among equal counts', () => {
  const headings = (config) => view({ columns: ['code'], ...config }).lines.filter((line) => !line.startsWith(' '));
  assert.deepEqual(headings({ grouping: ['subcategory'] }), [
    '- Група по клас: 5-7 клас · 1', '- Група по клас: 8-12 клас · 2', '- Група по клас: не е попълнено · 2',
  ]);
  // The empty value stays last.
  assert.deepEqual(headings({ grouping: ['subcategory'], groupOrder: { subcategory: 'desc' } }), [
    '- Група по клас: 8-12 клас · 2', '- Група по клас: 5-7 клас · 1', '- Група по клас: не е попълнено · 2',
  ]);
  assert.deepEqual(headings({ grouping: ['role'], groupOrder: { role: 'asc' } }), [
    '- Роля: Учител · 1', '- Роля: Придружител · 1', '- Роля: Ученик · 3',
  ]);
});

test('a count order is kept in the link only for a grouped level', () => {
  const table = view({ grouping: ['school', 'role'], groupOrder: { role: 'desc', category: 'asc' } });
  assert.equal(table.notices.length, 1);
  assert.deepEqual(table.settings.groupOrder, { role: 'desc' });
  const withoutRole = { ...table.settings, grouping: ['school'] };
  assert.deepEqual(expandedTableConfig(withoutRole, table.available), { v: 2, grouping: ['school'] });
});
