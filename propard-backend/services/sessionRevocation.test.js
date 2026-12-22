const test = require('node:test');
const assert = require('node:assert/strict');
const { revokeAllSessions } = require('./sessionRevocation');

test('revokes every active session and its OAuth tokens', async () => {
  const user = {
    sessionVersion: 4,
    activeSessions: [{ jti: 'session-a' }, { jti: 'session-b' }]
  };

  const calls = [];
  const models = {
    OAuthAccessToken: { updateMany: async (...args) => calls.push(['access', ...args]) },
    OAuthRefreshToken: { updateMany: async (...args) => calls.push(['refresh', ...args]) }
  };
  assert.equal(await revokeAllSessions(user, models), user);
  assert.equal(user.sessionVersion, 5);
  assert.deepEqual(user.activeSessions, []);
  assert.equal(calls.length, 2);
  assert.deepEqual(calls.map(call => call[0]).sort(), ['access', 'refresh']);
});

test('starts a session version when none exists and revokes OAuth tokens', async () => {
  const user = { activeSessions: [{ jti: 'session-a' }] };

  const models = {
    OAuthAccessToken: { updateMany: async () => ({}) },
    OAuthRefreshToken: { updateMany: async () => ({}) }
  };
  await revokeAllSessions(user, models);

  assert.equal(user.sessionVersion, 1);
  assert.deepEqual(user.activeSessions, []);
});
