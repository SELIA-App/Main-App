import assert from 'node:assert/strict';
import test from 'node:test';
import {
  emptyAdminParticipantFilters,
  filterAdminParticipants,
} from '../src/ui/lib/adminParticipantFiltering.ts';

const participant = (id, overrides = {}) => ({
  id,
  code: id,
  name: `Участник ${id}`,
  email: '',
  phone: '',
  category: 'Програмиране',
  turnedInAt: null,
  registration: {
    categoryId: 'programming',
    subcategoryId: 'junior',
    schoolId: 'school-a',
    participationRole: 'student',
    transportationType: 'organized_sofia',
    settlement: 'София',
  },
  operational: {
    school: { name: 'Училище А', settlement: 'София' },
    bus: { id: 'bus-a', name: 'Автобус А' },
    logistics: { boardedAt: null, arrivedAt: null },
  },
  ...overrides,
});

test('combines search, category, school, and arrival filters', () => {
  const matching = participant('A', {
    operational: {
      school: { name: 'Училище А', settlement: 'София' },
      bus: { id: 'bus-a', name: 'Автобус А' },
      logistics: { boardedAt: null, arrivedAt: '2026-10-16T08:00:00Z' },
    },
  });
  const others = [
    participant('B', { registration: { ...matching.registration, schoolId: 'school-b' } }),
    participant('C'),
  ];
  const filters = {
    ...emptyAdminParticipantFilters,
    search: 'участник a',
    categoryId: 'programming',
    schoolId: 'school-a',
    arrival: 'yes',
  };
  assert.deepEqual(filterAdminParticipants([matching, ...others], filters).map((row) => row.id), ['A']);
  assert.equal(filterAdminParticipants([matching, ...others], emptyAdminParticipantFilters).length, 3);
});

test('boarding applies only to organized transport and does not imply arrival', () => {
  const boarded = participant('boarded', {
    operational: {
      school: null,
      bus: { id: 'bus-a', name: 'Автобус А' },
      logistics: { boardedAt: '2026-10-16T07:00:00Z', arrivedAt: null },
    },
  });
  const personal = participant('personal', {
    registration: { ...boarded.registration, transportationType: 'personal' },
  });
  const rows = [boarded, personal];
  assert.deepEqual(filterAdminParticipants(rows, { ...emptyAdminParticipantFilters, boarding: 'yes' }).map((row) => row.id), ['boarded']);
  assert.deepEqual(filterAdminParticipants(rows, { ...emptyAdminParticipantFilters, arrival: 'yes' }), []);
  assert.deepEqual(filterAdminParticipants(rows, { ...emptyAdminParticipantFilters, arrival: 'no' }).map((row) => row.id), ['boarded', 'personal']);
});

test('cancelled registration without operational data stays in the unfiltered roster', () => {
  const cancelled = participant('cancelled', { operational: null });
  assert.deepEqual(filterAdminParticipants([cancelled], emptyAdminParticipantFilters), [cancelled]);
  assert.deepEqual(filterAdminParticipants([cancelled], { ...emptyAdminParticipantFilters, arrival: 'no' }), []);
  assert.deepEqual(filterAdminParticipants([cancelled], { ...emptyAdminParticipantFilters, submitted: 'no' }), []);
});

test('search matches the school by its full and its short name', () => {
  const row = participant('A', {
    schoolName: 'Природоматематическа гимназия "Акад. Иван Ценов"',
    schoolShortName: 'ПМГ Враца',
    operational: null,
  });
  const search = (text) => filterAdminParticipants([row], { ...emptyAdminParticipantFilters, search: text }).length;
  assert.equal(search('пмг враца'), 1);
  assert.equal(search('иван ценов'), 1);
  assert.equal(search('спмг'), 0);
});

test('filters by additional category and finds it by name', () => {
  const withExtra = participant('X', {
    registration: {
      categoryId: 'programming',
      participationRole: 'student',
      additionalCategories: [{ id: 'anecdote', name: 'Анекдот' }],
    },
  });
  const without = participant('Y');
  const rows = [withExtra, without];
  assert.deepEqual(
    filterAdminParticipants(rows, { ...emptyAdminParticipantFilters, additionalCategoryId: 'anecdote' }).map((r) => r.id),
    ['X'],
  );
  assert.deepEqual(
    filterAdminParticipants(rows, { ...emptyAdminParticipantFilters, search: 'анекдот' }).map((r) => r.id),
    ['X'],
  );
});
