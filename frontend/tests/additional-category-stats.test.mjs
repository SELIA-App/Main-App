import assert from 'node:assert/strict';
import test from 'node:test';
import { additionalCategoryLines } from '../src/ui/lib/additionalCategoryStats.ts';

const row = (...ids) => ({ registration: { additionalCategories: ids.map((id) => ({ id })) } });

test('one line per additional category with its participants, hidden ones included', () => {
  const categories = [
    { id: 'main', name: 'Програмиране' },
    { id: 'b', name: 'Рецитал', additionalOnly: true },
    { id: 'a', name: 'Анекдот', additionalOnly: true },
    { id: 'c', name: 'Шах' },
  ];
  const rows = [row('a'), row('a', 'b'), row(), { registration: {} }, row('c')];
  assert.deepEqual(additionalCategoryLines(rows, categories), [
    { label: 'Анекдот', value: 2 },
    { label: 'Рецитал', value: 1 },
    { label: 'Шах', value: 1 },
  ]);
});

test('an additional-only category nobody joined still has its line, a main category without additional members has none', () => {
  const lines = additionalCategoryLines([row()], [
    { id: 'main', name: 'Програмиране' },
    { id: 'x', name: 'Анекдот', additionalOnly: true },
  ]);
  assert.deepEqual(lines, [{ label: 'Анекдот', value: 0 }]);
});
