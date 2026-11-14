import assert from 'node:assert/strict';
import test from 'node:test';
import {
  EXPANDED_TABLE_VIEWS,
  availableViews,
  closeExpandedTable,
  currentView,
  defaultSettings,
  moveColumn,
  openExpandedTable,
  setColumnShown,
  setColumnWidths,
} from '../src/ui/lib/expandedParticipantTable.ts';
import {
  COLUMN_OPERATORS,
  PARTICIPANT_COLUMNS,
  availableColumns,
  cellAside,
  cellLines,
  detailsColumnIds,
  exportCell,
  exportColumnValue,
  formatColumnValue,
  IMPORTANT_COLUMN_IDS,
  internationalPhone,
  pickerLabel,
} from '../src/ui/lib/participantColumns.ts';
import {
  GROUPS,
  PARTICIPANTS_PATH,
  changeSettings,
  context,
  go,
  listFor,
  navigateSearch,
  participantsRouter,
  renderExpandedTable,
  rows,
  searchOf,
} from './fixtures/expanded-participant-table.mjs';

const organizer = listFor(GROUPS.organizer);
const logistics = listFor(GROUPS.logistics);
const DEFAULT_HEADERS = renderExpandedTable({ v: 2 }, organizer).headers;

async function expandedRouter(url = `${PARTICIPANTS_PATH}?search=Мария&filter=confirmed`) {
  const router = await participantsRouter(url);
  await navigateSearch(router, openExpandedTable);
  return router;
}

const shown = (router, list = organizer) => renderExpandedTable(searchOf(router).expanded, list);

test('the catalog describes each field once, with a type, its operators, formatting and export', () => {
  const ids = PARTICIPANT_COLUMNS.map((column) => column.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const column of PARTICIPANT_COLUMNS) {
    assert.ok(COLUMN_OPERATORS[column.type].length > 0, column.id);
    for (const row of rows) column.value(row, context);
    if (column.type === 'choice') assert.ok(column.options, column.id);
  }
  const byId = Object.fromEntries(PARTICIPANT_COLUMNS.map((column) => [column.id, column]));
  assert.equal(formatColumnValue(byId.boarded, true), 'Да');
  assert.equal(formatColumnValue(byId.diet, 'vegetarian'), 'Вегетарианец');
  assert.equal(formatColumnValue(byId.boardedAt, '2026-10-16T05:30:00Z'), '16.10.2026 08:30:00');
  assert.equal(formatColumnValue(byId.birthdate, '2013-04-02'), '02.04.2013');
  assert.equal(exportColumnValue(byId.grade, 6), 6);
  assert.equal(exportColumnValue(byId.email, null), '');
  // Only yes/no facts are totalled; grades, ranks and codes are labels.
  assert.deepEqual(
    PARTICIPANT_COLUMNS.filter((column) => column.summable).map((column) => column.type),
    PARTICIPANT_COLUMNS.filter((column) => column.summable).map(() => 'boolean'),
  );
  for (const id of ['grade', 'rank', 'code']) assert.equal(byId[id].summable, false);
});

test('every field the viewer may see is selectable, and nothing else', () => {
  const organizerIds = availableColumns(GROUPS.organizer).map((column) => column.id);
  assert.deepEqual(
    organizerIds,
    PARTICIPANT_COLUMNS.filter((column) => !column.groups.every((group) => group === 'turnIn')).map((column) => column.id),
  );
  const logisticsColumns = availableColumns(GROUPS.logistics);
  assert.ok(logisticsColumns.every((column) => column.groups.some((group) => ['basics', 'travel'].includes(group))));
  assert.ok(logisticsColumns.some((column) => column.id === 'bus'));
  assert.ok(!logisticsColumns.some((column) => column.id === 'email'));
  assert.deepEqual(
    availableColumns(GROUPS.turnIn).filter((column) => !column.groups.includes('basics')).map((column) => column.id),
    ['attended', 'turnedIn', 'turnedInAt'],
  );

  // Every available column can be shown and reads the viewer's rows.
  const all = renderExpandedTable({ v: 2, columns: organizerIds }, organizer);
  assert.equal(all.headers.length, organizerIds.length);
  assert.deepEqual(all.notices, []);
  const email = all.headers.indexOf('Имейл');
  assert.deepEqual(all.rows.map((cells) => cells[email]), ['maria@example.com', 'ivan@example.com', 'elena@example.com', 'petar@example.com', '—']);
});

test('shown, reordered and resized columns round-trip through the URL, refresh and Back/Forward', async () => {
  const router = await expandedRouter();
  await changeSettings(router, organizer, (settings) => setColumnShown(settings, 'email', true));
  await changeSettings(router, organizer, (settings) => moveColumn(setColumnShown(settings, 'category', false), 'email', -7));
  await changeSettings(router, organizer, (settings) => setColumnWidths(settings, { ...settings.widths, shortName: 320, email: 5000 }));

  const expected = ['Код', 'Имена със съкратено бащино', 'Имейл', 'Статус', 'Роля и клас', 'Група по клас', 'Училище', 'Населено място на училището', 'Транспорт', 'Настаняване'];
  const table = shown(router);
  assert.deepEqual(table.headers, expected);
  assert.equal(table.widths.shortName, 320);
  assert.equal(table.widths.email, 800);
  assert.deepEqual(table.rows[0].slice(0, 3), ['A01', 'Мария Петрова', 'maria@example.com']);

  const refreshed = await participantsRouter(router.state.location.href);
  assert.deepEqual(shown(refreshed), table);

  await go(router, 'back');
  assert.deepEqual(shown(router).headers, expected);
  assert.equal(shown(router).widths.shortName, 220);
  await go(router, 'back');
  assert.deepEqual(shown(router).headers, [...DEFAULT_HEADERS, 'Имейл']);
  await go(router, 'forward');
  await go(router, 'forward');
  assert.deepEqual(shown(router), table);
});

test('only settings that differ from the defaults are written to the URL', async () => {
  const router = await expandedRouter();
  await changeSettings(router, organizer, (settings) => setColumnShown(setColumnShown(settings, 'email', true), 'email', false));
  assert.deepEqual(searchOf(router).expanded, { v: 2 });
  await changeSettings(router, organizer, (settings) => setColumnShown(settings, 'code', false));
  assert.deepEqual(searchOf(router).expanded, {
    v: 2,
    columns: defaultSettings(availableColumns(GROUPS.organizer)).columns.filter((id) => id !== 'code'),
  });
});

test('the last shown column cannot be hidden', () => {
  const settings = { columns: ['name'], widths: {} };
  assert.deepEqual(setColumnShown(settings, 'name', false), settings);
});

test('reset restores the defaults, and closing keeps the simple table unchanged', async () => {
  const router = await expandedRouter();
  const { expanded: _, ...simple } = searchOf(router);
  await changeSettings(router, organizer, (settings) => setColumnWidths(setColumnShown(settings, 'email', true), { email: 300 }));
  assert.notDeepEqual(shown(router).headers, DEFAULT_HEADERS);

  await changeSettings(router, organizer, () => defaultSettings(availableColumns(GROUPS.organizer)));
  assert.deepEqual(searchOf(router).expanded, { v: 2 });
  assert.deepEqual(shown(router).headers, DEFAULT_HEADERS);

  await changeSettings(router, organizer, (settings) => setColumnShown(settings, 'email', true));
  await navigateSearch(router, closeExpandedTable);
  assert.deepEqual(searchOf(router), simple);
  await navigateSearch(router, openExpandedTable);
  assert.deepEqual(shown(router).headers, DEFAULT_HEADERS);
});

test('a shared URL applies the viewer\'s own permissions to the latest data', async () => {
  const router = await expandedRouter();
  await changeSettings(router, organizer, (settings) => setColumnShown(setColumnShown(settings, 'email', true), 'bus', true));
  const shared = await participantsRouter(router.state.location.href);

  const forOrganizer = shown(shared, organizer);
  assert.deepEqual(forOrganizer.headers.slice(-2), ['Имейл', 'Автобус']);
  assert.deepEqual(forOrganizer.notices, []);

  const forLogistics = shown(shared, logistics);
  assert.deepEqual(forLogistics.headers.slice(-2), ['Транспорт', 'Автобус']);
  assert.ok(!forLogistics.headers.includes('Настаняване'));
  assert.deepEqual(forLogistics.notices, [
    'info: Колони, които не са достъпни с вашите права, са пропуснати: „Настаняване“, „Имейл“.',
  ]);
  assert.ok(!JSON.stringify(forLogistics.rows).includes('@example.com'));

  const newcomer = { ...rows[4], id: 'reg-A06', basics: { ...rows[4].basics, code: 'A06', name: 'Нов Участник' } };
  assert.deepEqual(
    shown(shared, listFor(GROUPS.organizer, [...rows, newcomer])).rows.map((cells) => cells[0]),
    ['A01', 'A02', 'A03', 'A04', 'A05', 'A06'],
  );
});

test('an outdated or damaged configuration keeps what it can and says what it could not restore', async () => {
  const config = {
    v: 0,
    columns: ['email', 'bogus', 'name', 'name', 'bus'],
    widths: { name: 'wide', code: 120, email: 300 },
    filters: [{ column: 'email', operator: 'contains', value: '@' }],
    pivot: ['school'],
  };
  const router = await participantsRouter(`${PARTICIPANTS_PATH}?expanded=${encodeURIComponent(JSON.stringify(config))}`);
  const table = shown(router, logistics);
  assert.deepEqual(table.headers, ['Име', 'Автобус']);
  assert.deepEqual(table.settings.widths, { code: 120 });
  assert.deepEqual(table.notices, [
    'info: Адресът е от друга версия на таблицата. Възстановени са съвместимите настройки.',
    'info: Колони, които не са достъпни с вашите права, са пропуснати: „Имейл“.',
    'info: Непознати колони са пропуснати: „bogus“.',
    'info: Част от ширините на колоните не могат да бъдат възстановени.',
    'warning: Част от условията на филтъра са невалидни и не са приложени.',
    'warning: Изгледът не може да бъде възпроизведен напълно. От адреса не са приложени: „pivot“.',
  ]);

  const empty = shown(await participantsRouter(`${PARTICIPANTS_PATH}?expanded=${encodeURIComponent('{"columns":["bogus"]}')}`));
  assert.deepEqual(empty.headers, DEFAULT_HEADERS);
  assert.deepEqual(empty.notices, [
    'info: Непознати колони са пропуснати: „bogus“.',
    'info: Няма колони за показване от адреса. Показани са колоните по подразбиране.',
  ]);

  const wrongShape = shown(await participantsRouter(`${PARTICIPANTS_PATH}?expanded=${encodeURIComponent('{"v":1,"columns":"email"}')}`));
  assert.deepEqual(wrongShape.headers, DEFAULT_HEADERS);
  assert.deepEqual(wrongShape.notices, ['info: Изборът на колони не може да бъде възстановен. Показани са колоните по подразбиране.']);
});

test('the first change to a recovered view writes a clean configuration', async () => {
  const router = await participantsRouter(
    `${PARTICIPANTS_PATH}?expanded=${encodeURIComponent('{"columns":["email","name","bogus"],"filters":[]}')}`,
  );
  await changeSettings(router, logistics, (settings) => setColumnShown(settings, 'phone', true));
  assert.deepEqual(searchOf(router).expanded, { v: 2, columns: ['name', 'phone'] });
  assert.deepEqual(shown(router, logistics).notices, []);
});

test('transport and accommodation cells add the route, answers, hotel and room on their own lines', () => {
  const byId = Object.fromEntries(PARTICIPANT_COLUMNS.map((column) => [column.id, column]));
  const [maria, ivan, , petar] = rows;
  const lines = (column, row) => cellLines(byId[column], row, context);
  const withAnswers = (picked) => ({ ...petar, travel: { ...petar.travel, transportationOptions: picked } });

  assert.deepEqual(lines('transport', maria), ['Организиран', 'от София', 'Автобус 1']);
  assert.deepEqual(lines('transport', ivan), ['Собствен']);
  assert.deepEqual(lines('transport', withAnswers({ 'q-stop': 'Пазарджик' })), ['Организиран', 'от Пловдив, Пазарджик', 'Очаква разпределение']);
  // The form's order, whatever order the answers were stored in.
  assert.deepEqual(
    lines('transport', withAnswers({ 'q-stop': 'Пазарджик', 'q-departure': '7:30' })),
    ['Организиран', 'от Пловдив', '7:30', 'Пазарджик', 'Очаква разпределение'],
  );
  assert.equal(exportCell(byId.transport, maria, context), 'Организиран\nот София\nАвтобус 1');
  assert.equal(exportCell(byId.transport, rows[4], context), '');

  assert.deepEqual(lines('accommodation', maria), ['Организирано', 'Хотел Родина, стая 12']);
  assert.deepEqual(lines('accommodation', rows[2]), ['Организирано', 'Хотел Родина']);
  assert.deepEqual(lines('accommodation', petar), ['Организирано', 'Очаква разпределение']);
  assert.deepEqual(lines('accommodation', ivan), ['Собствено']);
});

test('prepared views group own transport and own accommodation last', () => {
  const byTransport = renderExpandedTable(EXPANDED_TABLE_VIEWS.find((view) => view.id === 'transport').config, organizer);
  assert.deepEqual(byTransport.headers, ['Код', 'Име', 'Роля и клас', 'Населено място на училището', 'Транспорт']);
  assert.deepEqual(byTransport.lines.filter((line) => line.startsWith('-')), [
    '- Транспорт: Организиран — от София · 2',
    '- Транспорт: Организиран — от Пловдив · 1',
    '- Транспорт: Собствен · 1',
    '- Транспорт: не е попълнено · 1',
  ]);

  const byPlacement = renderExpandedTable(EXPANDED_TABLE_VIEWS.find((view) => view.id === 'placement').config, organizer);
  assert.deepEqual(byPlacement.lines.filter((line) => line.startsWith('-')), [
    '- Място на настаняване: Хотел Родина · 2',
    '- Място на настаняване: Очаква разпределение · 1',
    '- Място на настаняване: Собствено · 1',
    '- Място на настаняване: не е попълнено · 1',
  ]);

  const bySchool = renderExpandedTable(EXPANDED_TABLE_VIEWS.find((view) => view.id === 'schools').config, organizer);
  assert.deepEqual(bySchool.codes, ['A01', 'A02', 'A03', 'A05']);
  assert.deepEqual(bySchool.notices, []);
});

test('badges, awards and certificates list short names by the participant\'s city, school and name', () => {
  const person = (row, shortName, settlement, school, additionalCategories = []) =>
    ({ ...row, basics: { ...row.basics, shortName, settlement, school, additionalCategories } });
  const SMG = rows[0].basics.school;
  const PMG = rows[1].basics.school;
  const list = listFor(GROUPS.organizer, [
    person(rows[0], 'Мария И. Петрова', 'София', SMG, [{ id: 'cat-it', name: 'Информатика' }]),
    person(rows[1], 'Иван Г. Георгиев', 'Враца', PMG),
    person(rows[2], 'Елена Д. Димитрова', 'София', PMG),
    person(rows[3], 'Ана П. Стоянова', 'София', SMG),
  ]);
  const view = renderExpandedTable(EXPANDED_TABLE_VIEWS.find((candidate) => candidate.id === 'badgesCertificates').config, list);

  assert.deepEqual(view.headers, [
    'Код', 'Имена със съкратено бащино', 'Училище', 'Клас', 'Роля', 'Населено място на участника',
    'Категории (всички)',
  ]);
  // Враца before София; in София ПМГ Враца before СМГ; in СМГ Ана before Мария.
  assert.deepEqual(view.codes, ['A02', 'A03', 'A04', 'A01']);
  const maria = view.rows[view.codes.indexOf('A01')];
  assert.equal(maria[6], `${context.categoryName('cat-math')}, Информатика`);
});

test('the smart test and timer views list who has arrived', () => {
  const view = (id) => renderExpandedTable(EXPANDED_TABLE_VIEWS.find((candidate) => candidate.id === id).config, organizer);
  const smart = view('smartTest');
  assert.deepEqual(smart.headers, ['Код', 'Име', 'Клас']);
  assert.deepEqual(smart.codes, ['A01']);
  assert.deepEqual(smart.notices, []);
  const timer = view('timer');
  assert.deepEqual(timer.headers, ['Код', 'Име', 'Категории (всички)']);
  assert.deepEqual(timer.settings.sorting, [{ id: 'category', desc: false }, { id: 'name', desc: false }]);
  assert.deepEqual(timer.codes, ['A01']);
});

test('the registry check lists arrival, role, phone and guardian by school, students before adults', () => {
  const view = renderExpandedTable(EXPANDED_TABLE_VIEWS.find((candidate) => candidate.id === 'registryCheck').config, organizer);
  assert.deepEqual(view.headers, ['Код', 'Име', 'Дошъл на място', 'Пристигане', 'Роля и клас', 'Телефон', 'Придружител', 'Дошъл на']);
  assert.deepEqual(view.notices, []);
  assert.deepEqual(view.lines, [
    '- Училище: ПМГ Враца, Враца · 2 · Дошъл на място: 0', '  A02', '  A04',
    '- Училище: СМГ, София · 2 · Дошъл на място: 1', '  A01', '  A03',
    '- Училище: не е попълнено · 1 · Дошъл на място: 0', '  A05',
  ]);
});

test('a view grouped by a field the viewer cannot see is not offered', () => {
  const ids = (list) => availableViews(availableColumns(list.groups)).map((view) => view.id);
  assert.deepEqual(ids(organizer), ['schools', 'schoolsHighlighted', 'transport', 'placement', 'badgesCertificates', 'smartTest', 'timer', 'registryCheck']);
  // „Смарт тест“ and „Таймер“ filter by arrival, which logistics cannot see.
  assert.deepEqual(ids(logistics), ['schools', 'schoolsHighlighted', 'transport', 'badgesCertificates', 'registryCheck']);
  const settings = renderExpandedTable(EXPANDED_TABLE_VIEWS.find((view) => view.id === 'transport').config, organizer).settings;
  assert.equal(currentView({ ...settings, widths: { name: 300 } }, availableColumns(organizer.groups), organizer.groups)?.id, 'transport');
});

test('role and grade share a cell; prepared views list students by grade, then the adults', () => {
  const byId = Object.fromEntries(PARTICIPANT_COLUMNS.map((column) => [column.id, column]));
  const [maria, , elena] = rows;
  assert.deepEqual(cellLines(byId.roleGrade, maria, context), ['Ученик', '6 клас']);
  assert.deepEqual(cellLines(byId.roleGrade, elena, context), ['Учител']);

  const view = EXPANDED_TABLE_VIEWS.find((candidate) => candidate.id === 'transport').config;
  const table = renderExpandedTable({ ...view, grouping: undefined }, organizer);
  assert.deepEqual(table.codes, ['A01', 'A04', 'A02', 'A03', 'A05']);
});

test('who still awaits a bus or a hotel can be filtered', () => {
  const awaiting = (field) => renderExpandedTable(
    { v: 2, filters: { join: 'and', items: [{ field, op: 'isTrue' }] } },
    organizer,
  ).codes;
  // A04 travels from Plovdiv with no bus, and their travel group has no hotel.
  assert.deepEqual(awaiting('awaitingBus'), ['A04']);
  assert.deepEqual(awaiting('awaitingHotel'), ['A04']);
});

test('an accompanying parent shows as the guardian', () => {
  const byId = Object.fromEntries(PARTICIPANT_COLUMNS.map((column) => [column.id, column]));
  const withPersonal = (personal) => ({ ...rows[0], personal: { ...rows[0].personal, ...personal } });
  const parent = withPersonal({ guardianType: 'parent', parentName: 'Петя Петрова', parentPhoneNumber: '0888999999' });
  assert.equal(byId.guardianName.value(parent, context), 'Петя Петрова');
  assert.equal(byId.guardianPhoneNumber.value(parent, context), '0888999999');
  const teacher = withPersonal({ guardianType: 'teacher', parentName: 'Петя Петрова' });
  assert.equal(byId.guardianName.value(teacher, context), null);
});

test('the guardian cell shows the kind beside the name and phone', () => {
  const byId = Object.fromEntries(PARTICIPANT_COLUMNS.map((column) => [column.id, column]));
  const withPersonal = (personal) => ({ ...rows[0], personal: { ...rows[0].personal, ...personal } });
  const teacher = withPersonal({ guardianType: 'teacher', guardianName: 'Елена Димитрова', guardianPhoneNumber: '0888333333' });
  assert.equal(cellAside(byId.companion, teacher, context), 'Учител');
  assert.deepEqual(cellLines(byId.companion, teacher, context), ['Елена Димитрова', '0888333333']);
  assert.equal(exportCell(byId.companion, teacher, context), 'Учител\nЕлена Димитрова\n0888333333');

  const alone = withPersonal({ guardianType: 'standalone' });
  assert.equal(cellAside(byId.companion, alone, context), null);
  assert.deepEqual(cellLines(byId.companion, alone, context), ['Самостоятелно']);
});

test('the transport view groups each route by the answers to its questions', () => {
  const answered = rows.map((row) => (row.basics.code === 'A01'
    ? row
    : row.basics.code === 'A03'
      ? { ...row, travel: { ...row.travel, transportationType: 'organized_plovdiv', transportationOptions: { 'q-departure': '7:30' } } }
      : row.basics.code === 'A04'
        ? { ...row, travel: { ...row.travel, transportationOptions: { 'q-departure': '8:00' } } }
        : row));
  const view = EXPANDED_TABLE_VIEWS.find((candidate) => candidate.id === 'transport').config;
  const table = renderExpandedTable(view, listFor(organizer.groups, answered));
  assert.deepEqual(table.lines.filter((line) => !line.startsWith('  A') && !line.startsWith('    A')), [
    '- Транспорт: Организиран — от София · 1',
    '- Транспорт: Организиран — от Пловдив · 2',
    '  - Подробности за пътуването: 7:30 · 1',
    '  - Подробности за пътуването: 8:00 · 1',
    '- Транспорт: Собствен · 1',
    '- Транспорт: не е попълнено · 1',
  ]);
});

test('the schools view shows the guardian in one column', () => {
  const view = EXPANDED_TABLE_VIEWS.find((candidate) => candidate.id === 'schools').config;
  assert.deepEqual(renderExpandedTable(view, organizer).headers, ['Код', 'Име', 'Роля и клас', 'Настаняване', 'Транспорт', 'Придружител']);
});

test('the additional categories column lists them all and needs only the basics', () => {
  const column = PARTICIPANT_COLUMNS.find((c) => c.id === 'additionalCategories');
  assert.equal(column.label, 'Допълнителни категории');
  assert.deepEqual(column.groups, ['basics']);
  const base = rows[0];
  const withExtra = {
    ...base,
    basics: {
      ...base.basics,
      additionalCategories: [
        { participationId: 'p1', categoryId: 'c1', name: 'Анекдот' },
        { participationId: 'p2', categoryId: 'c2', name: 'Рецитал' },
      ],
    },
  };
  assert.equal(column.value(withExtra, context), 'Анекдот, Рецитал');
  assert.equal(column.value(base, context), null);
  assert.ok(availableColumns(GROUPS.logistics).some((c) => c.id === 'additionalCategories'));
});

test('important columns are starred where columns are picked, and only there', () => {
  const byId = Object.fromEntries(PARTICIPANT_COLUMNS.map((column) => [column.id, column]));
  for (const id of IMPORTANT_COLUMN_IDS) assert.ok(byId[id], `${id} is a column`);
  assert.equal(pickerLabel(byId.school), '★ Училище');
  assert.equal(pickerLabel(byId.email), 'Имейл');
  assert.deepEqual(
    PARTICIPANT_COLUMNS.filter((column) => IMPORTANT_COLUMN_IDS.has(column.id)).map((column) => column.label).sort(),
    ['Дошъл на място', 'Име', 'Категория', 'Категории (всички)', 'Имена със съкратено бащино', 'Код', 'Клас', 'Населено място на участника', 'Придружител',
      'Роля и клас', 'Телефон', 'Училище', 'Ще присъства'].sort(),
  );
  assert.equal(byId.school.label, 'Училище');
});

test('the code and name columns open the details, or the first column when none of them is shown', () => {
  assert.deepEqual([...detailsColumnIds(['code', 'shortName', 'status', 'name'])], ['code', 'shortName', 'name']);
  assert.deepEqual([...detailsColumnIds(['school', 'shortName'])], ['shortName']);
  assert.deepEqual([...detailsColumnIds(['school', 'grade'])], ['school']);
  assert.deepEqual([...detailsColumnIds([])], []);
});

test('a phone with its country code but no plus gets the plus', () => {
  assert.equal(internationalPhone('359888123456'), '+359888123456');
  assert.equal(internationalPhone('44 20 7946 0958'), '+44 20 7946 0958');
  assert.equal(internationalPhone('+359888123456'), '+359888123456');
  assert.equal(internationalPhone('0888123456'), '0888123456');
  assert.equal(internationalPhone('1234567'), '1234567');
  assert.equal(internationalPhone('няма'), 'няма');
  assert.equal(internationalPhone(null), null);
  const phone = PARTICIPANT_COLUMNS.find((column) => column.id === 'phone');
  assert.equal(phone.value({ travel: { phone: '359888123456' } }, {}), '+359888123456');
});
