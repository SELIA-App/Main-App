import assert from 'node:assert/strict';
import test from 'node:test';
import { closeExpandedTable, openExpandedTable } from '../src/ui/lib/expandedParticipantTable.ts';
import {
  GROUPS,
  PARTICIPANTS_PATH,
  ROW_CODES,
  go,
  listFor,
  navigateSearch,
  participantsRouter,
  renderExpandedTable,
  rows,
  searchOf,
} from './fixtures/expanded-participant-table.mjs';

/** The simple table narrowed to waitlisted IT participants, one of them open in the drawer. */
const SIMPLE_URL = `${PARTICIPANTS_PATH}?filter=waitlisted&categoryId=cat-it&search=Петър&participant=reg-A04`;
const organizer = listFor(GROUPS.organizer);

/** What the expanded table shows for the router's current URL, or null while the simple table is open. */
function displayed(router, list = organizer) {
  const { expanded } = searchOf(router);
  return expanded === undefined ? null : renderExpandedTable(expanded, list);
}

test('expanding opens default columns over every active registration, ignoring simple-table filters', async () => {
  const router = await participantsRouter(SIMPLE_URL);
  assert.equal(displayed(router), null);

  await navigateSearch(router, openExpandedTable);

  const table = displayed(router);
  assert.deepEqual(table.notices, []);
  assert.deepEqual(table.headers, [
    'Код', 'Имена със съкратено бащино', 'Статус', 'Роля и клас', 'Категория', 'Група по клас', 'Училище',
    'Населено място на училището', 'Транспорт', 'Настаняване',
  ]);
  assert.deepEqual(table.rows.map((cells) => cells[0]), ROW_CODES);
  assert.deepEqual(table.rows[0], [
    'A01', 'Мария Петрова', 'Потвърдена', 'Ученик\n6 клас', 'Математика', '5-7 клас', 'СМГ\nСофия',
    'София', 'Организиран\nот София\nАвтобус 1', 'Организирано\nХотел Родина, стая 12',
  ]);
  assert.deepEqual(table.rows[4], [
    'A05', 'Без Данни', 'Потвърдена', 'Придружител', '—', '—', '—', '—', '—', '—',
  ]);
});

test('closing restores the simple table with its previous configuration', async () => {
  const router = await participantsRouter(SIMPLE_URL);
  const before = searchOf(router);

  await navigateSearch(router, openExpandedTable);
  const { expanded, ...simple } = searchOf(router);
  assert.deepEqual(expanded, { v: 2 });
  assert.deepEqual(simple, before);

  await navigateSearch(router, closeExpandedTable);
  assert.deepEqual(searchOf(router), before);
  assert.equal(displayed(router), null);
  assert.equal(router.state.location.href.includes('expanded'), false);
});

test('expanded mode survives a refresh, and Back/Forward move between the two tables', async () => {
  const router = await participantsRouter(SIMPLE_URL);
  await navigateSearch(router, openExpandedTable);

  const refreshed = await participantsRouter(router.state.location.href);
  assert.deepEqual(displayed(refreshed), displayed(router));
  assert.deepEqual(searchOf(refreshed), searchOf(router));

  await go(router, 'back');
  assert.equal(displayed(router), null);
  assert.equal(searchOf(router).filter, 'waitlisted');
  await go(router, 'forward');
  assert.deepEqual(displayed(router).rows.map((cells) => cells[0]), ROW_CODES);
});

test('the URL carries configuration only, never participant records', async () => {
  const router = await participantsRouter(PARTICIPANTS_PATH);
  await navigateSearch(router, openExpandedTable);
  const href = decodeURIComponent(router.state.location.href);
  for (const row of rows) {
    for (const value of [row.basics.name, row.basics.code, row.personal.email, row.travel.phone]) {
      if (value) assert.equal(href.includes(value), false, `${value} leaked into ${href}`);
    }
  }
});

test('a saved URL shows the latest active registrations', async () => {
  const router = await participantsRouter(PARTICIPANTS_PATH);
  await navigateSearch(router, openExpandedTable);
  const later = await participantsRouter(router.state.location.href);
  const cancelledSince = rows.map((row) =>
    row.basics.code === 'A02' ? { ...row, basics: { ...row.basics, status: 'cancelled_by_participant' } } : row,
  );
  assert.deepEqual(
    displayed(later, listFor(GROUPS.organizer, cancelledSince)).rows.map((cells) => cells[0]),
    ROW_CODES.filter((code) => code !== 'A02'),
  );
});

test('an unreadable expanded value opens the default table with a notice, and URL parameters cannot widen it', async () => {
  const router = await participantsRouter(
    `${PARTICIPANTS_PATH}?expanded=garbage&includeCancelled=true&groups=admin&scopes=events%3Aadmin`,
  );
  const table = displayed(router, listFor(GROUPS.logistics));
  assert.deepEqual(table.notices, [
    'warning: Настройките в адреса не могат да бъдат прочетени. Показан е изгледът по подразбиране.',
  ]);
  assert.deepEqual(table.headers, [
    'Код', 'Имена със съкратено бащино', 'Статус', 'Роля и клас', 'Категория', 'Група по клас', 'Училище', 'Населено място на училището', 'Транспорт',
  ]);
  assert.deepEqual(table.rows.map((cells) => cells[0]), ROW_CODES);
});
