import assert from 'node:assert/strict';
import test from 'node:test';
import { missingProfileFields } from '../src/core/entities/participant.ts';

const complete = {
  givenName: 'Мария',
  middleName: 'Иванова',
  familyName: 'Петрова',
  birthdate: '2008-05-01',
  gender: 'female',
};

test('a complete profile is missing nothing', () => {
  assert.deepEqual([...missingProfileFields(complete)], []);
});

test('an unknown profile reports nothing missing', () => {
  assert.deepEqual([...missingProfileFields(null)], []);
});

test('null, empty and whitespace-only fields all count as missing', () => {
  const missing = missingProfileFields({
    ...complete,
    givenName: '',
    middleName: '   ',
    familyName: null,
  });
  assert.deepEqual([...missing].sort(), ['familyName', 'givenName', 'middleName']);
});

test('every field is checked, not only the names', () => {
  assert.deepEqual([...missingProfileFields({ ...complete, birthdate: '' })], ['birthdate']);
  assert.deepEqual([...missingProfileFields({ ...complete, gender: null })], ['gender']);
});

test('an unusable gender or birthdate counts as missing', () => {
  assert.deepEqual([...missingProfileFields({ ...complete, gender: 'other' })], ['gender']);
  assert.deepEqual([...missingProfileFields({ ...complete, birthdate: '01.05.2008' })], ['birthdate']);
});
