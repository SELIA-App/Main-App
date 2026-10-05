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
