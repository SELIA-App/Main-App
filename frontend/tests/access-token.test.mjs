import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createAccessTokenRequester,
  TokenUnavailableError,
} from '../src/infrastructure/auth/accessToken.ts';
import {
  clearSessionExpired,
  getSessionExpired,
  reportSessionExpired,
  SessionExpiredError,
} from '../src/infrastructure/auth/sessionExpiry.ts';

function rotatingIssuer() {
  let refreshToken = 0;
  let overlapping = 0;
  let highestOverlap = 0;

  return {
    async issue(resource) {
      const presentedToken = refreshToken;
      overlapping += 1;
      highestOverlap = Math.max(highestOverlap, overlapping);
      await new Promise((resolve) => setTimeout(resolve, 5));
      overlapping -= 1;
      if (presentedToken !== refreshToken) throw new Error('invalid_grant');
      refreshToken += 1;
      return `${resource ?? 'account'}:${refreshToken}`;
    },
    get highestOverlap() {
      return highestOverlap;
    },
  };
}

test('resource and account requests cannot reuse one rotating refresh token', async () => {
  const issuer = rotatingIssuer();
  const getToken = createAccessTokenRequester(issuer.issue, 'logto-token');

  assert.deepEqual(await Promise.all([
    getToken('registration-api'),
    getToken(),
    getToken('registration-api'),
  ]), ['registration-api:1', 'account:2', 'registration-api:3']);
  assert.equal(issuer.highestOverlap, 1);
});

test('a shared browser lock serializes requests from separate tabs', async () => {
  const issuer = rotatingIssuer();
  let lockQueue = Promise.resolve();
  const locks = {
    request(_name, callback) {
      const result = lockQueue.then(callback);
      lockQueue = result.then(() => undefined, () => undefined);
      return result;
    },
  };
  const tabOne = createAccessTokenRequester(issuer.issue, 'logto-token', locks);
  const tabTwo = createAccessTokenRequester(issuer.issue, 'logto-token', locks);

  assert.deepEqual(await Promise.all([tabOne('registration-api'), tabTwo()]), [
    'registration-api:1',
    'account:2',
  ]);
  assert.equal(issuer.highestOverlap, 1);
});

test('unavailable Web Locks fall back to the local queue', async () => {
  const issuer = rotatingIssuer();
  const locks = { request: async () => { throw new Error('Locks unavailable'); } };
  const getToken = createAccessTokenRequester(issuer.issue, 'logto-token', locks);

  assert.deepEqual(await Promise.all([getToken('registration-api'), getToken()]), [
    'registration-api:1',
    'account:2',
  ]);
  assert.equal(issuer.highestOverlap, 1);
});

test('a token failure inside a browser lock is not retried as a lock failure', async () => {
  let calls = 0;
  const locks = { request: async (_name, callback) => callback() };
  const getToken = createAccessTokenRequester(async () => {
    calls += 1;
    throw new Error('Logto unavailable');
  }, 'logto-token', locks);

  await assert.rejects(getToken(), /Logto unavailable/);
  assert.equal(calls, 1);
});

test('a failed token request does not block the queue or claim session expiry', async () => {
  clearSessionExpired();
  let calls = 0;
  const getToken = createAccessTokenRequester(async () => {
    calls += 1;
    return calls === 1 ? undefined : 'recovered-token';
  }, 'logto-token');

  await assert.rejects(getToken(), TokenUnavailableError);
  assert.equal(getSessionExpired(), false);
  assert.equal(await getToken(), 'recovered-token');
});

test('queued work stops after session expiry instead of starting another refresh', async () => {
  clearSessionExpired();
  let release;
  let calls = 0;
  const getToken = createAccessTokenRequester(async () => {
    calls += 1;
    await new Promise((resolve) => { release = resolve; });
    return 'old-token';
  }, 'logto-token');

  const first = getToken();
  const second = getToken();
  await new Promise((resolve) => setTimeout(resolve, 0));
  reportSessionExpired();
  release();

  await assert.rejects(first, SessionExpiredError);
  await assert.rejects(second, SessionExpiredError);
  assert.equal(calls, 1);
  clearSessionExpired();
});
