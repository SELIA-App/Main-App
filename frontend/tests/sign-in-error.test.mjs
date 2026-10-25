import assert from 'node:assert/strict';
import test from 'node:test';
import {
  classifySignInError,
  fetchServerTime,
  signInErrorCode,
} from '../src/infrastructure/auth/signInError.ts';

const named = (name, props = {}) => Object.assign(new Error('x'), { name, ...props });

test('a wrong device clock is recognised from the SDK and from jose', () => {
  assert.equal(classifySignInError(named('LogtoError', { code: 'id_token.invalid_iat' })), 'clock');
  assert.equal(classifySignInError(named('JWTExpired', { code: 'ERR_JWT_EXPIRED' })), 'clock');
  assert.equal(
    classifySignInError(
      named('JWTClaimValidationFailed', { code: 'ERR_JWT_CLAIM_VALIDATION_FAILED', claim: 'nbf' }),
    ),
    'clock',
  );
});

test('a wrong audience is not blamed on the clock', () => {
  assert.equal(
    classifySignInError(
      named('JWTClaimValidationFailed', { code: 'ERR_JWT_CLAIM_VALIDATION_FAILED', claim: 'aud' }),
    ),
    'unknown',
  );
});

test('every other SDK failure maps to something the user can act on', () => {
  const cases = [
    [named('LogtoError', { code: 'callback_uri_verification.error_found' }), 'cancelled'],
    [named('LogtoClientError', { code: 'sign_in_session.not_found' }), 'session_lost'],
    [named('LogtoError', { code: 'callback_uri_verification.state_mismatched' }), 'session_lost'],
    [named('LogtoRequestError', { code: 'oidc.invalid_grant' }), 'code_rejected'],
    [named('LogtoError', { code: 'unexpected_response_error' }), 'network'],
    [named('JWKSTimeout', { code: 'ERR_JWKS_TIMEOUT' }), 'network'],
    [new TypeError('Failed to fetch'), 'network'],
    [named('LogtoError', { code: 'crypto_subtle_unavailable' }), 'insecure'],
    [named('LogtoError', { code: 'id_token.invalid_token' }), 'unknown'],
    [new Error('boom'), 'unknown'],
    [undefined, 'unknown'],
  ];
  for (const [error, failure] of cases) {
    assert.equal(classifySignInError(error), failure, String(error?.code ?? error?.name));
  }
});

test('the error code shown for support', () => {
  assert.equal(signInErrorCode(named('LogtoError', { code: 'id_token.invalid_iat' })), 'id_token.invalid_iat');
  assert.equal(signInErrorCode(new TypeError('Failed to fetch')), 'TypeError');
  assert.equal(signInErrorCode(undefined), null);
});

test('server time comes from the API Date header', async () => {
  const server = await fetchServerTime(async () => ({
    headers: new Headers({ date: 'Mon, 26 Oct 2026 15:00:00 GMT' }),
  }));
  assert.ok(Math.abs(server.getTime() - Date.parse('2026-10-26T15:00:00Z')) < 1000);
  assert.equal(await fetchServerTime(async () => ({ headers: new Headers() })), null);
  assert.equal(
    await fetchServerTime(async () => {
      throw new TypeError('offline');
    }),
    null,
  );
});
