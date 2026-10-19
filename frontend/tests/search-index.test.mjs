import assert from 'node:assert/strict';
import test from 'node:test';
import { createSearchIndex } from '../src/ui/lib/searchText.ts';

const schools = [
  { label: 'Средно училище "Христо Ботев"', keywords: ['СУ "Христо Ботев"'] },
  { label: 'Математическа гимназия', keywords: ['МГ'] },
];
const search = createSearchIndex(schools, s => [s.label, ...s.keywords]);

test('an empty or blank query matches every option', () => {
  assert.equal(search('').length, 2);
  assert.equal(search('   ').length, 2);
});

test('matching ignores case, quotes and extra whitespace', () => {
  assert.deepEqual(search('  христо   ботев'), [schools[0]]);
  assert.deepEqual(search('"ХРИСТО'), [schools[0]]);
});

test('keywords are searched too', () => {
  assert.deepEqual(search('мг'), [schools[1]]);
  assert.deepEqual(search('нищо такова'), []);
});
