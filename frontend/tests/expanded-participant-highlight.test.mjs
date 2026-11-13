import assert from 'node:assert/strict';
import test from 'node:test';
import { EXPANDED_TABLE_VIEWS, expandedTableConfig } from '../src/ui/lib/expandedParticipantTable.ts';
import { displayLines, groupKey, headingLabel } from '../src/ui/lib/participantGrouping.ts';
import { comparedColumns, highlightDifferences, isStudent } from '../src/ui/lib/participantHighlight.ts';
import { GROUPS, activeConfig, context, listFor, renderExpandedTable, rows } from './fixtures/expanded-participant-table.mjs';

const organizer = listFor(GROUPS.organizer);
const BUS_2 = { id: 'bus-2', name: 'Автобус 2' };

const view = (config, list = organizer) => renderExpandedTable({ v: 2, ...activeConfig(config) }, list);

/**
 * The highlighted table as text: a heading with its count of rows with
 * differences, a row as its code, tone (0 green) and darker cells.
 */
function highlighted(table, compares) {
  const { settings, available, groups } = table;
  const shown = settings.columns.map((id) => available.find((column) => column.id === id));
  const compared = comparedColumns(shown, settings.grouping, settings.compared);
  const highlight = highlightDifferences(groups, compared, context, compares);
  return {
    compared: compared.map((column) => column.id),
    lines: displayLines([], groups, []).map((line) => {
      if (line.kind === 'group') return `${headingLabel(line)}: ${highlight.differing.get(groupKey(line.group.path))}`;
      const tone = highlight.rows.get(line.row.id);
      if (!tone) return `  ${line.row.basics.code} -`;
      const { differing } = tone;
      return `  ${line.row.basics.code} ${tone.tone}${differing.size ? ` [${[...differing].join(', ')}]` : ''}`;
    }),
  };
}

/** Five students of one school travelling with the school, two of them otherwise. */
function oneSchool() {
  const [first] = rows;
  const student = (code, travel = {}) => ({
    ...first,
    id: `reg-${code}`,
    basics: { ...first.basics, code, name: code },
    travel: { ...first.travel, ...travel },
  });
  return listFor(GROUPS.organizer, [
    student('S1'), student('S2'), student('S3'),
    student('S4', { bus: BUS_2 }),
    student('S5', { transportationType: 'personal', bus: null }),
  ]);
}

test('the most common values are green, other rows take a tone each, and the cells that differ are marked', () => {
  const table = view({ columns: ['code', 'name', 'transport'], grouping: ['school'], highlight: true }, oneSchool());
  assert.deepEqual(highlighted(table), {
    compared: ['transport'],
    lines: [
      'Училище: СМГ, София: 2',
      '  S1 0', '  S2 0', '  S3 0',
      '  S4 1 [transport]',
      '  S5 2 [transport]',
    ],
  });
});

test('with no single most common value nothing is green, and every column that varies is marked', () => {
  const table = view({ columns: ['code', 'transport', 'accommodation'], grouping: ['school'], highlight: true });
  assert.deepEqual(highlighted(table).lines, [
    // Own transport and accommodation against none: each alone, so both differ.
    'Училище: ПМГ Враца, Враца: 2',
    '  A02 1 [transport, accommodation]',
    '  A04 2 [transport, accommodation]',
    // The teacher has no room: the two differ only in accommodation.
    'Училище: СМГ, София: 2',
    '  A01 1 [accommodation]',
    '  A03 2 [accommodation]',
    // One participant has nothing to differ from.
    'Училище: не е попълнено: 0',
    '  A05 0',
  ]);
});

test('only the students are compared when asked, the adults are left as they are', () => {
  const table = view({ columns: ['code', 'transport', 'accommodation'], grouping: ['school'], highlight: true });
  assert.deepEqual(highlighted(table, isStudent).lines, [
    'Училище: ПМГ Враца, Враца: 2',
    '  A02 1 [transport, accommodation]',
    '  A04 2 [transport, accommodation]',
    'Училище: СМГ, София: 0',
    '  A01 0',
    '  A03 -',
    'Училище: не е попълнено: 0',
    '  A05 -',
  ]);
});

test('names, codes, grades and the grouping fields are compared only when chosen', () => {
  const columns = ['code', 'name', 'roleGrade', 'school', 'transport', 'phone', 'arrivedAt'];
  assert.deepEqual(highlighted(view({ columns, grouping: ['school'], highlight: true })).compared, ['transport']);
  assert.deepEqual(
    highlighted(view({ columns, grouping: ['school'], highlight: true, compared: { transport: false, phone: true, school: true } })).compared,
    ['phone'],
  );
});

test('an outer group counts the rows with differences in its inner groups', () => {
  const table = view({ columns: ['code', 'arrived'], grouping: ['accommodation', 'school'], highlight: true });
  assert.deepEqual(highlighted(table).lines.filter((line) => !line.startsWith(' ')), [
    'Настаняване: Собствено · Училище: ПМГ Враца, Враца: 0',
    'Настаняване: Организирано (хотел): 2',
    'Училище: ПМГ Враца, Враца: 0',
    'Училище: СМГ, София: 2',
    'Настаняване: не е попълнено: 0',
  ]);
});

test('highlighting is kept in the link only while the table is grouped, the chosen columns always', () => {
  const grouped = view({ grouping: ['school'], highlight: true, compared: { phone: true } });
  assert.equal(grouped.settings.highlight, true);
  assert.deepEqual(expandedTableConfig(grouped.settings, grouped.available), {
    v: 2, grouping: ['school'], highlight: true, compared: { phone: true },
  });
  const ungrouped = { ...grouped.settings, grouping: [], collapsed: [] };
  assert.deepEqual(expandedTableConfig(ungrouped, grouped.available), { v: 2, compared: { phone: true } });
  assert.equal(view({ highlight: true }).settings.highlight, false);
  // Only the students by default; comparing everyone is kept in the link.
  assert.equal(grouped.settings.studentsOnly, true);
  const everyone = view({ grouping: ['school'], highlight: true, studentsOnly: false });
  assert.equal(everyone.settings.studentsOnly, false);
  assert.deepEqual(expandedTableConfig(everyone.settings, everyone.available), {
    v: 2, grouping: ['school'], highlight: true, studentsOnly: false,
  });
  // A column outside the viewer's field groups is dropped from the choices.
  assert.deepEqual(view({ grouping: ['school'], compared: { email: true } }, listFor(GROUPS.logistics)).settings.compared, {});
});

test('the highlighted schools view compares accommodation, transport and the guardian', () => {
  const config = EXPANDED_TABLE_VIEWS.find((candidate) => candidate.id === 'schoolsHighlighted').config;
  const table = renderExpandedTable(config, organizer);
  assert.equal(table.settings.highlight, true);
  assert.deepEqual(highlighted(table).compared, ['accommodation', 'transport', 'companion']);
});
