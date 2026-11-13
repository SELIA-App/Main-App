import assert from 'node:assert/strict';
import test from 'node:test';
import { openExpandedTable, setColumnShown } from '../src/ui/lib/expandedParticipantTable.ts';
import {
  GROUPS,
  PARTICIPANTS_PATH,
  changeSettings,
  listFor,
  navigateSearch,
  participantsRouter,
  renderExpandedTable,
  searchOf,
  activeConfig,
} from './fixtures/expanded-participant-table.mjs';

const organizer = listFor(GROUPS.organizer);
const logistics = listFor(GROUPS.logistics);

const and = (...items) => ({ join: 'and', items });
const where = (field, op, value) => (value === undefined ? { field, op } : { field, op, value });

const view = (config, list = organizer) => renderExpandedTable({ v: 2, ...activeConfig(config) }, list);

/** The CSV as a spreadsheet opens it: rows of unquoted cells. */
const csvRows = (csv) => csv.split('\r\n').map((line) => line.slice(1, -1).split('","'));
const rowCodes = (report) => report.lines.filter((line) => line.kind === 'row').map((line) => line.cells[0]);

test('the CSV holds the shown columns in their order and the listed participants in table order', () => {
  const table = view({
    columns: ['code', 'grade', 'name', 'school', 'arrived'],
    filters: and(where('school', 'notEmpty')),
    sorting: [{ id: 'grade', desc: true }],
  });
  assert.deepEqual(table.codes, ['A02', 'A04', 'A01', 'A03']);
  assert.deepEqual(csvRows(table.csv), [
    ['Код', 'Клас', 'Име', 'Училище', 'Дошъл на място'],
    ['A02', '11', 'Иван Георгиев', 'ПМГ Враца\nВраца', 'Не'],
    ['A04', '9', 'Петър Стоянов', 'ПМГ Враца\nВраца', 'Не'],
    ['A01', '6', 'Мария Петрова', 'СМГ\nСофия', 'Да'],
    ['A03', '', 'Елена Димитрова', 'СМГ\nСофия', 'Не'],
  ]);
  // The cells the table shows, with its „—“ for an empty value left blank.
  assert.deepEqual(csvRows(table.csv).slice(1), table.rows.map((row) => row.map((cell) => (cell === '—' ? '' : cell))));
});

test('a grouped table exports collapsed groups in full: CSV as plain rows, Excel with headings and totals', () => {
  const table = view({
    columns: ['code', 'name', 'arrived'],
    grouping: ['school'],
    collapsed: [['school-smg']],
  });
  assert.deepEqual(table.lines, [
    '- Училище: ПМГ Враца, Враца · 2 · Дошъл на място: 0',
    '  A02',
    '  A04',
    '+ Училище: СМГ, София · 2 · Дошъл на място: 1',
    '- Училище: не е попълнено · 1 · Дошъл на място: 0',
    '  A05',
  ]);
  assert.deepEqual(csvRows(table.csv).map((row) => row[0]), ['Код', 'A02', 'A04', 'A01', 'A03', 'A05']);
  assert.deepEqual(table.report, {
    columns: [
      { label: 'Код', summable: false },
      { label: 'Име', summable: false },
      { label: 'Дошъл на място', summable: true },
    ],
    lines: [
      { kind: 'group', depth: 0, label: 'Училище: ПМГ Враца, Враца', count: 2, sums: [null, null, 0] },
      { kind: 'row', depth: 1, cells: ['A02', 'Иван Георгиев', 'Не'] },
      { kind: 'row', depth: 1, cells: ['A04', 'Петър Стоянов', 'Не'] },
      { kind: 'group', depth: 0, label: 'Училище: СМГ, София', count: 2, sums: [null, null, 1] },
      { kind: 'row', depth: 1, cells: ['A01', 'Мария Петрова', 'Да'] },
      { kind: 'row', depth: 1, cells: ['A03', 'Елена Димитрова', 'Не'] },
      { kind: 'group', depth: 0, label: 'Училище: не е попълнено', count: 1, sums: [null, null, 0] },
      { kind: 'row', depth: 1, cells: ['A05', 'Без Данни', 'Не'] },
    ],
    total: { count: 5, sums: [null, null, 1] },
  });
});

test('nested groups keep their levels in the Excel export', () => {
  const { report } = view({ columns: ['code', 'grade'], grouping: ['school', 'role'] });
  assert.deepEqual(
    report.lines.slice(0, 4),
    [
      // A school with only students shares one heading with its single inner group.
      { kind: 'group', depth: 0, label: 'Училище: ПМГ Враца, Враца · Роля: Ученик', count: 2, sums: [null, null] },
      { kind: 'row', depth: 1, cells: ['A02', 11] },
      { kind: 'row', depth: 1, cells: ['A04', 9] },
      { kind: 'group', depth: 0, label: 'Училище: СМГ, София', count: 2, sums: [null, null] },
    ],
  );
});

test('exports follow the status filter and never exceed the viewer’s field groups', () => {
  assert.deepEqual(rowCodes(view({ columns: ['code'] }).report), ['A01', 'A02', 'A03', 'A04', 'A05']);
  const withCancelled = view({ columns: ['code', 'status', 'cancellationReason'], withCancelled: true });
  assert.deepEqual(csvRows(withCancelled.csv).slice(-2), [
    ['C01', 'Отказана от участника', ''],
    ['C02', 'Отказана от администратор', 'Двойна регистрация'],
  ]);

  // A link made by an organizer, opened by a logistics desk.
  const shared = view({ columns: ['code', 'email', 'phone', 'cancellationReason'], withCancelled: true }, logistics);
  assert.deepEqual(csvRows(shared.csv)[0], ['Код', 'Телефон']);
  assert.deepEqual(rowCodes(shared.report), ['A01', 'A02', 'A03', 'A04', 'A05']);
  assert.ok(!shared.csv.includes('@example.com'));
  assert.ok(!JSON.stringify(shared.report).includes('@example.com'));
});

test('a saved view, configured step by step and reloaded, exports the same CSV and Excel table', async () => {
  const router = await participantsRouter(`${PARTICIPANTS_PATH}?search=Мария`);
  await navigateSearch(router, openExpandedTable);

  await changeSettings(router, organizer, (settings) => ({ ...settings, columns: ['code', 'name', 'school', 'grade'] }));
  await changeSettings(router, organizer, (settings) => setColumnShown(settings, 'arrived', true));
  await changeSettings(router, organizer, (settings) => ({
    ...settings,
    filters: and(...settings.filters.items, where('role', 'anyOf', ['student'])),
  }));
  await changeSettings(router, organizer, (settings) => ({ ...settings, sorting: [{ id: 'grade', desc: true }] }));
  await changeSettings(router, organizer, (settings) => ({ ...settings, grouping: ['school'], collapsed: [['ПМГ Враца']] }));

  const before = renderExpandedTable(searchOf(router).expanded, organizer);
  const reloaded = await participantsRouter(router.history.location.href);
  const after = renderExpandedTable(searchOf(reloaded).expanded, organizer);
  // The simple table's own search stays its own.
  assert.equal(searchOf(reloaded).search, 'Мария');

  assert.equal(after.csv, before.csv);
  assert.deepEqual(after.report, before.report);
  assert.deepEqual(csvRows(after.csv), [
    ['Код', 'Име', 'Училище', 'Клас', 'Дошъл на място'],
    ['A02', 'Иван Георгиев', 'ПМГ Враца\nВраца', '11', 'Не'],
    ['A04', 'Петър Стоянов', 'ПМГ Враца\nВраца', '9', 'Не'],
    ['A01', 'Мария Петрова', 'СМГ\nСофия', '6', 'Да'],
  ]);
  assert.deepEqual(after.report.lines, [
    { kind: 'group', depth: 0, label: 'Училище: ПМГ Враца, Враца', count: 2, sums: [null, null, null, null, 0] },
    { kind: 'row', depth: 1, cells: ['A02', 'Иван Георгиев', 'ПМГ Враца\nВраца', 11, 'Не'] },
    { kind: 'row', depth: 1, cells: ['A04', 'Петър Стоянов', 'ПМГ Враца\nВраца', 9, 'Не'] },
    { kind: 'group', depth: 0, label: 'Училище: СМГ, София', count: 1, sums: [null, null, null, null, 1] },
    { kind: 'row', depth: 1, cells: ['A01', 'Мария Петрова', 'СМГ\nСофия', 6, 'Да'] },
  ]);
  assert.deepEqual(after.report.total, { count: 3, sums: [null, null, null, null, 1] });
});
