import assert from 'node:assert/strict';
import test from 'node:test';
import { contactLinks, parseHelpVideos } from '../src/lib/deploymentContent.ts';

test('no contact env vars means no contacts', () => {
  assert.deepEqual(contactLinks({}), []);
  assert.deepEqual(contactLinks({ phone: '  ', email: '' }), []);
});

test('phones keep their written form and dial their digits; e-mails follow', () => {
  assert.deepEqual(
    contactLinks({ phone: '02 123 4567, +359 888 123 456', email: 'info@example.com' }),
    [
      { kind: 'phone', label: '02 123 4567', href: 'tel:021234567' },
      { kind: 'phone', label: '+359 888 123 456', href: 'tel:+359888123456' },
      { kind: 'email', label: 'info@example.com', href: 'mailto:info@example.com' },
    ],
  );
});

test('values that are not a phone or an e-mail are skipped', () => {
  assert.deepEqual(contactLinks({ phone: 'n/a', email: 'not an email' }), []);
});

test('help videos: "Title|URL" entries separated by ;', () => {
  assert.deepEqual(parseHelpVideos(undefined), []);
  assert.deepEqual(parseHelpVideos(''), []);
  assert.deepEqual(
    parseHelpVideos(' Регистрация | https://example.com/a ;Ученици|https://example.com/b?x=1;'),
    [
      { title: 'Регистрация', url: 'https://example.com/a' },
      { title: 'Ученици', url: 'https://example.com/b?x=1' },
    ],
  );
});

test('help videos without a title or an http(s) URL are skipped', () => {
  assert.deepEqual(
    parseHelpVideos('|https://example.com/a;Без адрес|;Скрипт|javascript:alert(1);Само заглавие'),
    [],
  );
});
