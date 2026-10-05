import assert from 'node:assert/strict';
import test from 'node:test';
import { dropNoiseExceptions } from '../src/infrastructure/analytics/exceptionFilter.ts';

const exception = (value) => ({
  event: '$exception',
  properties: { $exception_list: [{ type: 'Error', value }] },
});

test('drops the ResizeObserver loop browser notice', () => {
  assert.equal(
    dropNoiseExceptions(exception('ResizeObserver loop completed with undelivered notifications.')),
    null,
  );
  assert.equal(dropNoiseExceptions(exception('ResizeObserver loop limit exceeded')), null);
});

test('drops errors from injected crypto-wallet scripts', () => {
  assert.equal(
    dropNoiseExceptions(
      exception("undefined is not an object (evaluating 'window.ethereum.selectedAddress = undefined')"),
    ),
    null,
  );
});

test('drops opaque cross-origin "Script error."', () => {
  assert.equal(dropNoiseExceptions(exception('Script error.')), null);
  assert.equal(dropNoiseExceptions(exception('Script error')), null);
});

test('keeps an error that only mentions "Script error" in a longer message', () => {
  const real = exception('Script error. while parsing config: unexpected token');
  assert.equal(dropNoiseExceptions(real), real);
});

test('drops the Android in-app browser bridge error', () => {
  assert.equal(
    dropNoiseExceptions(exception('Error invoking postMessage: Java object is gone')),
    null,
  );
});

test('keeps real exceptions', () => {
  const real = exception("Cannot read properties of undefined (reading 'id')");
  assert.equal(dropNoiseExceptions(real), real);
});

test('keeps an event that mixes noise with a real exception', () => {
  const mixed = {
    event: '$exception',
    properties: {
      $exception_list: [
        { value: 'ResizeObserver loop completed with undelivered notifications.' },
        { value: 'TypeError: x is not a function' },
      ],
    },
  };
  assert.equal(dropNoiseExceptions(mixed), mixed);
});

test('leaves non-exception events and null untouched', () => {
  const pageview = { event: '$pageview', properties: {} };
  assert.equal(dropNoiseExceptions(pageview), pageview);
  assert.equal(dropNoiseExceptions(null), null);
});
