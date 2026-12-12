const test = require('node:test');
const assert = require('node:assert/strict');
const { hasActiveSession } = require('./sessionValidation');

const now = new Date('2026-12-12T12:00:00.000Z');

test('accepts a matching unexpired active session', () => {
  assert.equal(hasActiveSession([
    { jti: 'active-token', expiresAt: new Date(now.getTime() + 60000) }
  ], 'active-token', now), true);
});

test('rejects a token absent from active sessions', () => {
  assert.equal(hasActiveSession([], 'unknown-token', now), false);
});

test('rejects a missing token identifier', () => {
  assert.equal(hasActiveSession([{ jti: 'active-token', expiresAt: new Date(now.getTime() + 60000) }], null, now), false);
});

test('rejects expired active-session records', () => {
  assert.equal(hasActiveSession([
    { jti: 'expired-token', expiresAt: new Date(now.getTime() - 1) }
  ], 'expired-token', now), false);
});

test('rejects malformed session expiry values', () => {
  assert.equal(hasActiveSession([
    { jti: 'bad-token', expiresAt: 'not-a-date' }
  ], 'bad-token', now), false);
});
