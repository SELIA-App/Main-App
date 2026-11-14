// Shared fixture for the expanded participant table: an event's participant
// list as the server returns it for different permissions, the table the
// workspace renders from it, and a router over the page's real URL handling.
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from '@tanstack/react-router';
import { createTable } from '@tanstack/react-table';
import {
  expandedTableConfig,
  expandedTableOptions,
  needsCancelledRegistrations,
  readExpandedTable,
} from '../../src/ui/lib/expandedParticipantTable.ts';
import { availableColumns, cellAside, cellLines } from '../../src/ui/lib/participantColumns.ts';
import {
  displayLines,
  groupParticipantRows,
  headingDepth,
  headingLabel,
  summarize,
} from '../../src/ui/lib/participantGrouping.ts';
import { participantTableCsv, participantTableReport } from '../../src/ui/lib/participantTableExport.ts';
import { validateParticipantsSearch } from '../../src/ui/lib/participantsSearch.ts';

export const EVENT_SLUG = 'selia-2026';
export const PARTICIPANTS_PATH = `/events/${EVENT_SLUG}/participants`;

/** The field groups each viewer's participant list carries (ADR 0002). */
export const GROUPS = {
  organizer: ['basics', 'travel', 'accommodation', 'personal', 'certificates', 'admin'],
  logistics: ['basics', 'travel'],
  turnIn: ['basics', 'turnIn'],
};

/** Transport question ids per route, in the form's order. */
const TRANSPORT_QUESTIONS = { organized_plovdiv: ['q-departure', 'q-stop'] };
const CATEGORIES = { 'cat-math': 'Математика', 'cat-it': 'Информатика' };
const SUBCATEGORIES = { 'sub-junior': '5-7 клас', 'sub-senior': '8-12 клас' };

export const context = {
  categoryName: (id) => CATEGORIES[id] ?? null,
  subcategoryName: (id) => SUBCATEGORIES[id] ?? null,
  transportQuestionIds: (type) => TRANSPORT_QUESTIONS[type] ?? [],
};

const SMG = { id: 'school-smg', name: 'СМГ', settlement: 'София' };
const PMG = { id: 'school-pmg', name: 'ПМГ Враца', settlement: 'Враца' };
const BUS = { id: 'bus-1', name: 'Автобус 1' };
const HOTEL = { eventHotelId: 'eh-1', hotelId: 'h-1', name: 'Хотел Родина' };
const GROUP_SMG = { id: 'tg-smg', name: 'СМГ', manual: false };

/** One participant-list row carrying every field group. */
function participant(code, { basics = {}, travel = {}, accommodation = {}, personal = {}, certificates = {}, turnIn = {}, admin = {} }) {
  const status = basics.status ?? 'confirmed';
  return {
    id: `reg-${code}`,
    basics: {
      code, name: null, givenName: null, middleName: null, familyName: null, participationRole: 'student',
      school: null, settlement: null, grade: null, categoryId: null, subcategoryId: null, additionalCategories: [], status, ...basics,
      // The fixtures name no father, so the staff-list name is the display name.
      shortName: basics.shortName ?? basics.name ?? null,
    },
    travel: {
      phone: null, guardian: null, transportationType: null, transportationOptions: null, hotel: null, bus: null,
      boardedAt: null, transportStatus: null, ...travel,
    },
    accommodation: {
      accommodationType: null, travelGroup: null, room: null, accommodationStatus: null, willAttend: true,
      callStatus: 'not_called', note: null, arrivedAt: null, badgeIssuedAt: null, arrivalStatus: 'not_boarded',
      ...accommodation,
    },
    personal: {
      email: null, username: null, birthdate: null, gender: null, diet: null, tshirtSize: null, tshirtGender: null,
      guardianType: null, guardianName: null, guardianPhoneNumber: null, guardianPhone: null, payment: null,
      region: null, parentName: null, parentPhoneNumber: null, teacherSubject: null, ...personal,
    },
    certificates: {
      certificateWritten: false, rank: null, laureate: false, participations: [], attended: false, teamOrJury: false,
      ...certificates,
    },
    turnIn: { turnedInAt: null, attended: false, ...turnIn },
    admin: {
      logtoSubject: `sub-${code}`, attended: false, participantGroupId: null, cancellationReason: null,
      cancelledAt: null, cancelledBySubject: null, cancelledByName: null,
      createdAt: '2026-09-01T09:00:00Z', updatedAt: '2026-09-02T09:00:00Z', ...admin,
    },
  };
}

/**
 * Different roles, statuses, schools, categories, travel groups and grades,
 * plus a participant with every optional value empty. In page order.
 */
export const rows = [
  participant('A01', {
    basics: {
      name: 'Мария Петрова', givenName: 'Мария', familyName: 'Петрова', school: SMG, grade: 6,
      categoryId: 'cat-math', subcategoryId: 'sub-junior',
    },
    travel: { phone: '0888111111', transportationType: 'organized_sofia', bus: BUS, hotel: HOTEL, boardedAt: '2026-10-16T05:30:00Z' },
    accommodation: { accommodationType: 'organized', travelGroup: GROUP_SMG, room: { id: 'room-12', label: '12' }, arrivedAt: '2026-10-16T09:00:00Z', arrivalStatus: 'arrived' },
    personal: { email: 'maria@example.com', birthdate: '2013-04-02', gender: 'female', diet: 'vegetarian', tshirtSize: 'm' },
    certificates: { rank: 1, laureate: true, attended: true },
  }),
  participant('A02', {
    basics: {
      name: 'Иван Георгиев', school: PMG, grade: 11, settlement: 'Враца',
      categoryId: 'cat-math', subcategoryId: 'sub-senior',
    },
    travel: { phone: '0888222222', transportationType: 'personal' },
    accommodation: { accommodationType: 'personal' },
    personal: { email: 'ivan@example.com', gender: 'male', diet: 'omnivore' },
    certificates: { rank: 2, attended: true },
  }),
  participant('A03', {
    basics: { name: 'Елена Димитрова', participationRole: 'teacher', school: SMG },
    travel: { phone: '0888333333', transportationType: 'organized_sofia', bus: BUS, hotel: HOTEL },
    accommodation: { accommodationType: 'organized', travelGroup: GROUP_SMG },
    personal: { email: 'elena@example.com', teacherSubject: 'Математика' },
  }),
  participant('A04', {
    basics: {
      name: 'Петър Стоянов', status: 'waitlisted', school: PMG, grade: 9,
      categoryId: 'cat-it', subcategoryId: 'sub-senior',
    },
    travel: { phone: '0888444444', transportationType: 'organized_plovdiv' },
    accommodation: { accommodationType: 'organized' },
    personal: { email: 'petar@example.com' },
  }),
  participant('A05', { basics: { name: 'Без Данни', participationRole: 'chaperone' } }),
];

export const ROW_CODES = rows.map((row) => row.basics.code);

/** Registration history: the list carries these only on request, to the `admin` field group. */
export const cancelledRows = [
  participant('C01', {
    basics: { name: 'Отказал Сам', status: 'cancelled_by_participant', school: SMG, grade: 7 },
    admin: { cancelledAt: '2026-09-20T10:00:00Z', cancelledByName: 'Отказал Сам' },
  }),
  participant('C02', {
    basics: { name: 'Отказан Служебно', status: 'cancelled_by_admin', school: PMG, grade: 10 },
    admin: { cancellationReason: 'Двойна регистрация', cancelledAt: '2026-09-21T10:00:00Z', cancelledByName: 'Организатор' },
  }),
];

const strip = (row, groups) =>
  Object.fromEntries(Object.entries(row).filter(([key]) => key === 'id' || groups.includes(key)));

/** The participant list a viewer whose permissions unlock `groups` receives. */
export function listFor(groups, participants = rows) {
  return { groups, participants: participants.map((row) => strip(row, groups)) };
}

/**
 * The same list with cancelled registrations, as `includeCancelled=true`
 * answers it; refused without the `admin` field group, as the server does.
 */
export function withCancelled(list) {
  if (!list.groups.includes('admin')) throw new Error('403: cancelled registrations need events:admin');
  return { ...list, participants: [...list.participants, ...cancelledRows.map((row) => strip(row, list.groups))] };
}

/** The condition the expanded table starts with: the registrations that have not been cancelled. */
export const ACTIVE = { field: 'status', op: 'anyOf', value: ['confirmed', 'waitlisted'] };

/**
 * `config` as „Филтри“ leaves it when its conditions are added beside the
 * starting one; `withCancelled` removes that one instead.
 */
export function activeConfig({ withCancelled = false, ...config }) {
  if (withCancelled) return { ...config, filters: config.filters ?? { join: 'and', items: [] } };
  if (config.filters === undefined) return config;
  const items = config.filters.join === 'and' ? config.filters.items : [config.filters];
  return { ...config, filters: { join: 'and', items: [ACTIVE, ...items] } };
}

/**
 * What the expanded table shows for `param` over `list`: notices, headers,
 * cell text and the codes of the listed participants. Like the page, it
 * requests cancelled registrations only when the filters may show them.
 */
export function renderExpandedTable(param, list) {
  const available = availableColumns(list.groups);
  const { settings, notices } = readExpandedTable(param, available, list.groups);
  const source = needsCancelledRegistrations(settings, list.groups) ? withCancelled(list) : list;
  const options = expandedTableOptions({ rows: source.participants, available, settings, context });
  const table = createTable({ ...options, state: {}, onStateChange: () => {}, renderFallbackValue: null });
  table.setOptions((previous) => ({ ...previous, state: { ...table.initialState, ...options.state } }));
  const columns = table.getVisibleLeafColumns();
  return {
    notices: notices.map((notice) => `${notice.tone}: ${notice.text}`),
    headers: columns.map((column) => column.columnDef.header),
    widths: Object.fromEntries(columns.map((column) => [column.id, column.getSize()])),
    rows: table.getRowModel().rows.map((row) =>
      // A cell's lines as the table stacks them, its side label first.
      row.getVisibleCells().map((cell) => {
        const column = cell.column.columnDef.meta.participantColumn;
        return [cellAside(column, row.original, context), ...cellLines(column, row.original, context)].filter(Boolean).join('\n');
      }),
    ),
    codes: table.getRowModel().rows.map((row) => row.original.basics.code),
    ...groupedView(options.data, settings, available),
    ...exported(options.data, settings, available),
    settings,
    available,
  };
}

/**
 * What „Изтегли“ produces: the CSV text, and the table the Excel export sends
 * to the server to render.
 */
function exported(data, settings, available) {
  const report = participantTableReport({
    rows: data,
    groups: groupParticipantRows(data, { ...settings, available, context }),
    shown: settings.columns.flatMap((id) => available.find((column) => column.id === id) ?? []),
    available,
    context,
  });
  return { report, csv: participantTableCsv(report) };
}

/**
 * The table's lines as text: `- Училище: СМГ · 2 · Дошъл на място: 1` for an
 * expanded group (`+` when collapsed) with the „Да“ counts of the shown
 * summable columns, the participant code for a row, indented by level.
 */
function groupedView(data, settings, available) {
  const groups = groupParticipantRows(data, { ...settings, available, context });
  const shownSummable = settings.columns.map((id) => available.find((column) => column.id === id)).filter((column) => column?.summable);
  const sums = (summary) => shownSummable.map((column) => ` · ${column.label}: ${summary.sums[column.id]}`).join('');
  const summary = summarize(data, available, context);
  return {
    groups,
    lines: displayLines(data, groups, settings.collapsed).map((line) =>
      line.kind === 'group'
        ? `${'  '.repeat(headingDepth(line))}${line.collapsed ? '+' : '-'} ${headingLabel(line)} · ${line.group.count}${sums(line.group)}`
        : `${'  '.repeat(line.depth)}${line.row.basics.code}`),
    total: `Общо: ${summary.count}${sums(summary)}`,
  };
}

/**
 * A router over the participant page's URL handling, opened at `href` as on a
 * page load. Outside a browser the router answers a URL it rewrites into
 * canonical form with a redirect, which is followed here as the browser's
 * in-place replacement would be.
 */
export async function participantsRouter(href) {
  const root = createRootRoute();
  const page = createRoute({
    getParentRoute: () => root,
    path: '/events/$eventSlug/participants',
    validateSearch: validateParticipantsSearch,
  });
  const router = createRouter({
    routeTree: root.addChildren([page]),
    history: createMemoryHistory({ initialEntries: [href] }),
  });
  await router.load();
  const location = router.state.redirect?.headers.get('Location');
  return location && location !== href ? participantsRouter(location) : router;
}

/** Navigates the participant page to `search(current)`, as its toolbar actions do. */
export async function navigateSearch(router, search) {
  await router.navigate({
    to: '/events/$eventSlug/participants',
    params: { eventSlug: EVENT_SLUG },
    search,
  });
}

/** Changes the expanded table's settings the way its controls do: one new history entry. */
export async function changeSettings(router, list, change) {
  const { settings, available } = renderExpandedTable(searchOf(router).expanded, list);
  await navigateSearch(router, (search) => ({ ...search, expanded: expandedTableConfig(change(settings), available) }));
}

/**
 * Browser Back or Forward, settled. Without a mounted `RouterProvider` nothing
 * reloads the router on a history change, so this does.
 */
export async function go(router, direction) {
  if (direction === 'back') router.history.back();
  else router.history.forward();
  await router.load();
}

/** The validated search the page reads, without unset keys. */
export const searchOf = (router) => Object.fromEntries(
  Object.entries(router.state.matches.at(-1).search).filter(([, value]) => value !== undefined),
);
