import assert from 'node:assert/strict';
import test from 'node:test';
import { accountDraftFrom, credentialsText, displayPhone } from '../src/lib/newAccount.ts';

test('a search that found nobody starts the form: e-mail, phone or name', () => {
  assert.deepEqual(accountDraftFrom(' ana@example.com '), { email: 'ana@example.com' });
  assert.deepEqual(accountDraftFrom('0888 123 456'), { phone: '0888 123 456' });
  assert.deepEqual(accountDraftFrom('Ана Иванова Петрова'), { givenName: 'Ана', familyName: 'Петрова' });
  assert.deepEqual(accountDraftFrom('Ана'), { givenName: 'Ана' });
  assert.deepEqual(accountDraftFrom('  '), {});
});

test('the credentials read as plain text, the phone with a +', () => {
  assert.equal(displayPhone('359888123456'), '+359888123456');
  assert.equal(
    credentialsText(
      { subject: 's', name: 'Ана Петрова', email: 'ana@example.com', phone: '359888123456', password: 'Ab3_cdefghkm' },
      'https://selia.example',
    ),
    'Име: Ана Петрова\nАдрес за вход: https://selia.example\nИмейл: ana@example.com\nТелефон: +359888123456\nПарола: Ab3_cdefghkm',
  );
});
