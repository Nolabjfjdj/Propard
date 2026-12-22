const test = require('node:test');
const assert = require('node:assert/strict');

const OAuthClient = require('../models/OAuthClient');
const OAuthAuthorizationCode = require('../models/OAuthAuthorizationCode');
const OAuthAccessToken = require('../models/OAuthAccessToken');
const OAuthRefreshToken = require('../models/OAuthRefreshToken');

test('OAuth client model restricts public-client registration capabilities', () => {
  const schema = OAuthClient.schema;

  assert.deepEqual(schema.path('tokenEndpointAuthMethod').enumValues, ['none']);
  assert.equal(schema.path('grantTypes').doValidateSync(['authorization_code', 'refresh_token']), undefined);
  assert.ok(schema.path('grantTypes').doValidateSync(['authorization_code', 'client_credentials']));
  assert.equal(schema.path('responseTypes').doValidateSync(['code']), undefined);
  assert.ok(schema.path('responseTypes').doValidateSync(['token']));
  assert.equal(schema.path('scopes').doValidateSync(['profile.read', 'friends.read']), undefined);
  assert.equal(schema.path('scopes').doValidateSync(['profile.read', 'offline_access']), undefined);
  assert.equal(schema.path('scopes').doValidateSync(['profile.read', 'friend_requests.read', 'knowledge.read']), undefined);
  assert.ok(schema.path('scopes').doValidateSync(['profile.read', 'messages.read']));
  assert.equal(schema.path('clientId').options.unique, true);
  assert.ok(schema.path('lastUsedAt'));
  assert.equal(schema.path('expiresAt').options.required, true);
  assert.equal(
    schema.indexes().some(([keys, options]) => keys.expiresAt === 1 && options.expireAfterSeconds === 0),
    true
  );
});

test('authorization codes are hashed, PKCE-bound, scoped and expire automatically', () => {
  const schema = OAuthAuthorizationCode.schema;

  assert.equal(schema.path('codeHash').options.select, false);
  assert.equal(schema.path('codeHash').options.unique, true);
  assert.equal(schema.path('codeChallengeMethod').options.enum.includes('S256'), true);
  assert.equal(schema.path('userId').options.required, true);
  assert.equal(
    schema.indexes().some(([keys, options]) => keys.expiresAt === 1 && options.expireAfterSeconds === 0),
    true
  );
});

test('access tokens store only a hash and have revocation and expiry fields', () => {
  const schema = OAuthAccessToken.schema;

  assert.equal(schema.path('tokenHash').options.select, false);
  assert.equal(schema.path('tokenHash').options.unique, true);
  assert.equal(schema.path('familyId').options.required, true);
  assert.ok(schema.path('revokedAt'));
  assert.ok(schema.path('audience'));
  assert.ok(schema.path('scopes'));
  assert.equal(
    schema.indexes().some(([keys, options]) => keys.expiresAt === 1 && options.expireAfterSeconds === 0),
    true
  );
  assert.equal(
    schema.indexes().some(([keys]) => keys.familyId === 1 && keys.revokedAt === 1),
    true
  );
});

test('refresh tokens support rotation and family-level revocation', () => {
  const schema = OAuthRefreshToken.schema;

  assert.equal(schema.path('tokenHash').options.select, false);
  assert.equal(schema.path('replacedByHash').options.select, false);
  assert.ok(schema.path('familyId'));
  assert.ok(schema.path('usedAt'));
  assert.ok(schema.path('revokedAt'));
  assert.equal(
    schema.indexes().some(([keys, options]) => keys.expiresAt === 1 && options.expireAfterSeconds === 0),
    true
  );
  assert.equal(
    schema.indexes().some(([keys]) => keys.familyId === 1 && keys.revokedAt === 1),
    true
  );
});
