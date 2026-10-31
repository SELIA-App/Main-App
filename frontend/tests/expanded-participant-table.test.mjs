import assert from 'node:assert/strict';
import test from 'node:test';
import {
  closeExpandedTable,
  expandedTableView,
  openExpandedTable,
} from '../src/ui/lib/expandedParticipantTable.ts';
import { filterAdminParticipants } from '../src/ui/lib/adminParticipantFiltering.ts';
import {
  PARTICIPANTS_PATH,
  activeIds,
  go,
  navigateSearch,
  participants,
  participantsRouter,
  searchOf,
} from './fixtures/expanded-participant-table.mjs';

/** The simple table narrowed to waitlisted IT participants, one of them open in the drawer. */
const SIMPLE_URL = `${PARTICIPANTS_PATH}?filter=waitlisted&categoryId=cat-it&search=Петър&participant=a04`;

const simpleRows = (search) =>
  filterAdminParticipants(
    participants.filter((row) => !search.filter || row.status === search.filter),
    {
      search: search.search ?? '', categoryId: search.categoryId ?? '', subcategoryId: '', busId: '',
      schoolId: '', city: '', role: '', boarding: '', arrival: '', submitted: '',
    },
  ).map((row) => row.id);

/** What the expanded table shows for the router's current URL: headers and cell text per row. */
function displayed(router) {
  const { expanded } = searchOf(router);
  if (!expanded) return null;
  const view = expandedTableView(expanded, participants);
  return {
    headers: view.columns.map((column) => column.label),
    rows: view.rows.map((row) => view.columns.map((column) => column.value(row) ?? '—')),
  };
}

test('expanding opens default columns over every active registration, ignoring simple-table filters', async () => {
  const router = await participantsRouter(SIMPLE_URL);
  assert.deepEqual(simpleRows(searchOf(router)), ['a04']);
  assert.equal(displayed(router), null);

  await navigateSearch(router, openExpandedTable);

  const table = displayed(router);
  assert.deepEqual(table.headers, [
    'Код', 'Име', 'Статус', 'Роля', 'Категория', 'Група по клас', 'Клас', 'Училище',
    'Населено място', 'Транспорт', 'Настаняване',
  ]);
  assert.deepEqual(table.rows.map((cells) => cells[0]), activeIds.map((id) => id.toUpperCase()));
  assert.deepEqual(table.rows[0], [
    'A01', 'Мария Петрова', 'Потвърдена', 'Ученик', 'Математика', '5-7 клас', 6, 'СМГ',
    'София', 'Организиран — от София', 'Организирано (хотел)',
  ]);
  assert.deepEqual(table.rows[4], [
    'A05', 'Без Данни', 'Потвърдена', 'Придружител', '—', '—', '—', '—', '—', '—', '—',
  ]);
});

test('closing restores the simple table with its previous configuration', async () => {
  const router = await participantsRouter(SIMPLE_URL);
  const before = searchOf(router);

  await navigateSearch(router, openExpandedTable);
  const { expanded, ...simple } = searchOf(router);
  assert.deepEqual(expanded, { v: 1 });
  assert.deepEqual(simple, before);

  await navigateSearch(router, closeExpandedTable);
  assert.deepEqual(searchOf(router), before);
  assert.equal(displayed(router), null);
  assert.deepEqual(simpleRows(searchOf(router)), ['a04']);
  assert.equal(router.state.location.href.includes('expanded'), false);
});

test('expanded mode survives a refresh, and Back/Forward move between the two tables', async () => {
  const router = await participantsRouter(SIMPLE_URL);
  await navigateSearch(router, openExpandedTable);
  const href = router.state.location.href;

  const refreshed = await participantsRouter(href);
  assert.deepEqual(displayed(refreshed), displayed(router));
  assert.deepEqual(searchOf(refreshed), searchOf(router));

  await go(router, 'back');
  assert.equal(displayed(router), null);
  assert.deepEqual(simpleRows(searchOf(router)), ['a04']);
  await go(router, 'forward');
  assert.deepEqual(displayed(router).rows.map((cells) => cells[0]), activeIds.map((id) => id.toUpperCase()));
});

test('the URL carries configuration only, never participant records', async () => {
  const router = await participantsRouter(PARTICIPANTS_PATH);
  await navigateSearch(router, openExpandedTable);
  const href = decodeURIComponent(router.state.location.href);
  for (const row of participants) {
    for (const value of [row.name, row.email, row.phone, row.code]) {
      if (value) assert.equal(href.includes(value), false, `${value} leaked into ${href}`);
    }
  }
});

test('the expanded view reflects the latest rows rather than those seen when the URL was made', async () => {
  const router = await participantsRouter(PARTICIPANTS_PATH);
  await navigateSearch(router, openExpandedTable);
  const later = await participantsRouter(router.state.location.href);
  const { expanded } = searchOf(later);
  const cancelledSince = participants.map((row) =>
    row.id === 'a02' ? { ...row, status: 'cancelled_by_participant' } : row,
  );
  assert.deepEqual(
    expandedTableView(expanded, cancelledSince).rows.map((row) => row.id),
    activeIds.filter((id) => id !== 'a02'),
  );
});

test('an unreadable expanded value opens the default table, and URL parameters cannot widen it', async () => {
  const router = await participantsRouter(
    `${PARTICIPANTS_PATH}?expanded=garbage&includeCancelled=true&groups=admin&scopes=events%3Aadmin`,
  );
  assert.deepEqual(searchOf(router).expanded, { v: 1 });
  assert.deepEqual(
    displayed(router).rows.map((cells) => cells[0]),
    activeIds.map((id) => id.toUpperCase()),
  );
});
