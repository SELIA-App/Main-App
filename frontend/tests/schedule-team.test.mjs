import assert from 'node:assert/strict';
import test from 'node:test';
import {
  barRange,
  bookedAt,
  entryMatches,
  memberLoad,
  sortLoads,
  validateScheduleSearch,
} from '../src/lib/scheduleTeam.ts';

const entry = (id, startTime, endTime, owners = [], extra = {}) => ({
  id,
  title: `Запис ${id}`,
  startTime,
  endTime,
  audiences: [],
  withdrawnAt: null,
  owners: owners.map((subject) => ({ subject, name: null, task: '', overlapsWith: [] })),
  ...extra,
});

test('the group filter keeps the entries for that group and those for everyone', () => {
  const forAll = entry('a', null, null);
  const students = entry('b', null, null, [], { audiences: ['students'] });
  const jury = entry('c', null, null, [], { audiences: ['jury', 'teachers'] });
  const kept = [forAll, students, jury].filter((e) => entryMatches(e, { audience: 'teachers' }));
  assert.deepEqual(kept.map((e) => e.id), ['a', 'c']);
});

test('the person filter keeps their entries, and combines with the group', () => {
  const mine = entry('a', null, null, ['ana'], { audiences: ['students'] });
  const other = entry('b', null, null, ['ivo']);
  const mineForJury = entry('c', null, null, ['ana'], { audiences: ['jury'] });
  const kept = [mine, other, mineForJury].filter((e) =>
    entryMatches(e, { owner: 'ana', audience: 'students' }),
  );
  assert.deepEqual(kept.map((e) => e.id), ['a']);
});

test('a load counts Tasks, merges shared time once and marks the overlapping run', () => {
  const day = [
    entry('a', '10:00', '11:00', ['ana']),
    entry('b', '10:30', '12:00', ['ana']),
    entry('c', '12:00', '12:30', ['ana']),
    entry('point', '15:00', null, ['ana']),
    entry('untimed', null, null, ['ana']),
    entry('gone', '16:00', '17:00', ['ana'], { withdrawnAt: '2026-10-01T00:00:00Z' }),
    entry('other', '09:00', '10:00', ['ivo']),
  ];
  const load = memberLoad('ana', day);
  assert.equal(load.tasks, 5);
  assert.equal(load.minutes, 150);
  assert.deepEqual(
    load.segments.map((s) => [s.start / 60, s.end / 60, s.entryIds, s.overlap]),
    [
      [10, 10.5, ['a'], false],
      [10.5, 11, ['a', 'b'], true],
      [11, 12, ['b'], false],
      [12, 12.5, ['c'], false],
    ],
  );
});

test('a load is marked when one of their entries has an Overlap', () => {
  const clash = entry('a', '10:00', '11:00', ['ana']);
  clash.owners[0].overlapsWith = ['b'];
  assert.equal(memberLoad('ana', [clash]).overlap, true);
  assert.equal(memberLoad('ana', [entry('a', '10:00', '11:00', ['ana'])]).overlap, false);
});

test('the bars span 08–20, wider when someone works outside', () => {
  assert.deepEqual(barRange([]), { from: 8, to: 20 });
  const early = memberLoad('ana', [entry('a', '06:30', '07:00', ['ana']), entry('b', '20:00', '21:15', ['ana'])]);
  assert.deepEqual(barRange([early]), { from: 6, to: 22 });
});

test('members with an Overlap come first, then by the chosen order', () => {
  const row = (name, tasks, minutes, overlap = false) => ({
    subject: name,
    name,
    tasks,
    minutes,
    overlap,
    segments: [],
  });
  const rows = [row('Борис', 1, 300), row('Ана', 3, 60), row('Вера', 0, 0, true), row('Галя', 3, 30)];
  assert.deepEqual(sortLoads(rows, 'tasks').map((r) => r.name), ['Вера', 'Ана', 'Галя', 'Борис']);
  assert.deepEqual(sortLoads(rows, 'time').map((r) => r.name), ['Вера', 'Борис', 'Ана', 'Галя']);
  assert.deepEqual(sortLoads(rows, 'name').map((r) => r.name), ['Вера', 'Ана', 'Борис', 'Галя']);
});

test('booked at a time: their live entries that overlap it, except the one being edited', () => {
  const day = [
    entry('a', '10:00', '11:00', ['ana']),
    entry('b', '11:00', '12:00', ['ana']),
    entry('c', '10:30', null, ['ana']),
    entry('gone', '10:00', '11:00', ['ana'], { withdrawnAt: '2026-10-01T00:00:00Z' }),
    entry('other', '10:00', '11:00', ['ivo']),
  ];
  const ids = (slot) => bookedAt('ana', day, slot).map((r) => r.id);
  assert.deepEqual(ids({ startTime: '10:15', endTime: '11:00' }), ['a', 'c']);
  assert.deepEqual(ids({ startTime: '10:15', endTime: '11:00', exceptId: 'a' }), ['c']);
  assert.deepEqual(ids({ startTime: '11:00', endTime: '11:30' }), ['b']);
  assert.deepEqual(ids({ startTime: '10:30', endTime: null }), ['a']);
  assert.deepEqual(ids({ startTime: null, endTime: null }), []);
});

test('the address keeps a known group and a subject, and drops anything else', () => {
  assert.deepEqual(validateScheduleSearch({ audience: 'jury', owner: 'ana' }), {
    audience: 'jury',
    owner: 'ana',
  });
  assert.deepEqual(validateScheduleSearch({ audience: 'pets', owner: '' }), {
    audience: undefined,
    owner: undefined,
  });
});
