import assert from 'node:assert/strict';
import test from 'node:test';
import { LogtoClientError, LogtoRequestError } from '@logto/react';
import {
  clearSessionExpired,
  getSessionExpired,
  isUnrecoverableTokenError,
  reportSessionExpired,
  subscribeSessionExpiry,
} from '../src/infrastructure/auth/sessionExpiry.ts';
import {
  peekPostLoginRedirect,
  rememberPostLoginRedirect,
  safeInternalPath,
  takePostLoginRedirect,
} from '../src/infrastructure/auth/postLoginRedirect.ts';

test('only unrecoverable Logto token errors expire the session', () => {
  assert.equal(isUnrecoverableTokenError(new LogtoClientError('not_authenticated')), true);
  assert.equal(isUnrecoverableTokenError(new LogtoRequestError('invalid_grant', 'Expired')), true);
  // Logto's token endpoint prefixes OAuth errors with `oidc.` in its response.
  assert.equal(isUnrecoverableTokenError(new LogtoRequestError('oidc.invalid_grant', 'Grant request is invalid.', new Response(null, { status: 400 }))), true);
  assert.equal(isUnrecoverableTokenError(new LogtoRequestError('invalid_token', 'Rejected')), true);
  assert.equal(isUnrecoverableTokenError(new LogtoRequestError('oidc.invalid_token', 'Rejected', new Response(null, { status: 400 }))), true);
  assert.equal(isUnrecoverableTokenError(new LogtoRequestError('oidc.invalid_request', 'Bad request', new Response(null, { status: 400 }))), false);
  assert.equal(isUnrecoverableTokenError(new LogtoRequestError('unexpected', 'Rejected', new Response(null, { status: 401 }))), true);
  assert.equal(isUnrecoverableTokenError(new LogtoRequestError('forbidden', 'Denied', new Response(null, { status: 403 }))), false);
  assert.equal(isUnrecoverableTokenError(new LogtoRequestError('server_error', 'Unavailable', new Response(null, { status: 503 }))), false);
  assert.equal(isUnrecoverableTokenError(new TypeError('Failed to fetch')), false);
});

test('session expiry is a single persistent notification', () => {
  const values = [];
  const unsubscribe = subscribeSessionExpiry(() => values.push(getSessionExpired()));
  assert.equal(getSessionExpired(), false);
  reportSessionExpired();
  reportSessionExpired();
  assert.equal(getSessionExpired(), true);
  assert.deepEqual(values, [true]);
  clearSessionExpired();
  assert.equal(getSessionExpired(), false);
  assert.deepEqual(values, [true, false]);
  unsubscribe();
});

test('post-login redirects preserve app state and reject external destinations', () => {
  const origin = 'https://portal.example';
  assert.equal(safeInternalPath('/me/event?step=2#payment', origin), '/me/event?step=2#payment');
  assert.equal(safeInternalPath('/', origin), '/');

  for (const unsafe of [
    'https://attacker.example',
    '//attacker.example/path',
    '/\\\\attacker.example/path',
    'me',
    '',
  ]) {
    assert.equal(safeInternalPath(unsafe, origin), '/');
  }
});

test('a successful callback consumes the saved page only once', () => {
  const values = new Map();
  const previousWindow = globalThis.window;
  const previousStorage = globalThis.sessionStorage;
  globalThis.window = { location: { origin: 'https://portal.example', pathname: '/me', search: '?tab=all', hash: '#history' } };
  globalThis.sessionStorage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: (key) => values.delete(key),
  };

  try {
    rememberPostLoginRedirect();
    assert.equal(peekPostLoginRedirect(), '/me?tab=all#history');
    assert.equal(takePostLoginRedirect(), '/me?tab=all#history');
    assert.equal(takePostLoginRedirect(), '/');
  } finally {
    globalThis.window = previousWindow;
    globalThis.sessionStorage = previousStorage;
  }
});

test('blocked return URL storage falls back to the home page', () => {
  const previousWindow = globalThis.window;
  const previousStorage = globalThis.sessionStorage;
  globalThis.window = { location: { origin: 'https://portal.example', pathname: '/me', search: '', hash: '' } };
  globalThis.sessionStorage = {
    getItem: (key) => { if (key === 'postLoginRedirect') throw new Error('Return URL blocked'); return null; },
    setItem: (key) => { if (key === 'postLoginRedirect') throw new Error('Return URL blocked'); },
    removeItem: (key) => { if (key === 'postLoginRedirect') throw new Error('Return URL blocked'); },
  };

  try {
    assert.doesNotThrow(() => rememberPostLoginRedirect('/me'));
    assert.equal(takePostLoginRedirect(), '/');
  } finally {
    globalThis.window = previousWindow;
    globalThis.sessionStorage = previousStorage;
  }
});
