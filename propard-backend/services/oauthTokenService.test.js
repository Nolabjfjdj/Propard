const test = require('node:test');
const assert = require('node:assert/strict');
const { createOAuthTokenService, parseScopeString } = require('./oauthTokenService');
const { createPkceChallenge, hashOpaqueToken } = require('./oauthCrypto');

function matches(record, filter) {
  return Object.entries(filter).every(([key, expected]) => {
    const actual = record[key];
    if (expected && typeof expected === 'object' && expected.$gt) {
      return actual != null && new Date(actual) > expected.$gt;
    }
    if (expected && typeof expected === 'object' && Object.hasOwn(expected, '$ne')) {
      return actual !== expected.$ne;
    }
    return actual === expected;
  });
}

function createMemoryModel(initial = [], defaults = {}) {
  const records = [...initial];
  return {
    records,
    async findOne(filter) {
      return records.find(record => matches(record, filter)) || null;
    },
    async findOneAndUpdate(filter, update) {
      const record = records.find(item => matches(item, filter));
      if (!record) return null;
      Object.assign(record, update.$set || {});
      return { ...record };
    },
    async create(document) {
      const record = { ...defaults, ...document };
      records.push(record);
      return record;
    },
    async updateMany(filter, update) {
      let modifiedCount = 0;
      for (const record of records) {
        if (matches(record, filter)) {
          Object.assign(record, update.$set || {});
          modifiedCount++;
        }
      }
      return { matchedCount: modifiedCount, modifiedCount };
    },
    async updateOne(filter, update) {
      const record = records.find(item => matches(item, filter));
      if (!record) return { matchedCount: 0, modifiedCount: 0 };
      Object.assign(record, update.$set || {});
      return { matchedCount: 1, modifiedCount: 1 };
    }
  };
}

function createHarness() {
  const now = new Date('2026-12-12T12:00:00.000Z');
  let tokenNumber = 0;
  const models = {
    OAuthClient: createMemoryModel([{
      clientId: 'chatgpt-client',
      disabledAt: null,
      grantTypes: ['authorization_code', 'refresh_token'],
      scopes: ['profile.read', 'friends.read', 'groups.read'],
      redirectUris: ['https://chatgpt.com/callback']
    }]),
    OAuthAuthorizationCode: createMemoryModel(),
    OAuthAccessToken: createMemoryModel(),
    OAuthRefreshToken: createMemoryModel([], { usedAt: null, revokedAt: null })
  };
  const service = createOAuthTokenService(models, {
    now: () => new Date(now),
    generateOpaqueToken: () => `opaque-token-${++tokenNumber}-${'x'.repeat(32)}`
  });
  return { now, models, service };
}


test('parses OAuth scope strings separated by spaces, tabs, and newlines', () => {
  assert.deepEqual(
    parseScopeString('profile.read friends.read\tgroups.read\noffline_access'),
    ['profile.read', 'friends.read', 'groups.read', 'offline_access']
  );
  assert.deepEqual(parseScopeString('  profile.read   groups.read  '), ['profile.read', 'groups.read']);
  assert.deepEqual(
    parseScopeString('profile.read friend_requests.read knowledge.read'),
    ['profile.read', 'friend_requests.read', 'knowledge.read']
  );
  assert.equal(parseScopeString('profile.read unknown.read'), null);
  assert.equal(parseScopeString('   '), null);
  assert.equal(parseScopeString(['profile.read']), null);
});

test('rejects invalid PKCE without consuming the authorization code', async () => {
  const { now, models, service } = createHarness();
  const verifier = 'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk';
  const code = 'authorization-code-secret';
  models.OAuthAuthorizationCode.records.push({
    codeHash: hashOpaqueToken(code),
    userId: 'user-1',
    clientId: 'chatgpt-client',
    redirectUri: 'https://chatgpt.com/callback',
    scopes: ['profile.read'],
    codeChallenge: createPkceChallenge(verifier),
    codeChallengeMethod: 'S256',
    audience: 'https://propard.site/api/mcp',
    expiresAt: new Date(now.getTime() + 60000),
    consumedAt: null
  });

  await assert.rejects(
    service.exchangeAuthorizationCode({
      code,
      clientId: 'chatgpt-client',
      redirectUri: 'https://chatgpt.com/callback',
      codeVerifier: 'a'.repeat(43)
    }),
    error => error.oauthCode === 'invalid_grant'
  );

  assert.equal(models.OAuthAuthorizationCode.records[0].consumedAt, null);
});

test('exchanges a valid authorization code once and stores only token hashes', async () => {
  const { now, models, service } = createHarness();
  const verifier = 'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk';
  const code = 'authorization-code-secret';
  models.OAuthAuthorizationCode.records.push({
    codeHash: hashOpaqueToken(code),
    userId: 'user-1',
    clientId: 'chatgpt-client',
    redirectUri: 'https://chatgpt.com/callback',
    scopes: ['profile.read', 'groups.read'],
    codeChallenge: createPkceChallenge(verifier),
    codeChallengeMethod: 'S256',
    audience: 'https://propard.site/api/mcp',
    expiresAt: new Date(now.getTime() + 60000),
    consumedAt: null
  });

  const result = await service.exchangeAuthorizationCode({
    code,
    clientId: 'chatgpt-client',
    redirectUri: 'https://chatgpt.com/callback',
    codeVerifier: verifier
  });

  assert.equal(result.token_type, 'Bearer');
  assert.equal(result.scope, 'profile.read groups.read');
  assert.ok(result.access_token);
  assert.ok(result.refresh_token);
  assert.equal(models.OAuthAccessToken.records[0].tokenHash, hashOpaqueToken(result.access_token));
  assert.equal(models.OAuthRefreshToken.records[0].tokenHash, hashOpaqueToken(result.refresh_token));
  assert.equal(models.OAuthAccessToken.records[0].tokenHash.includes(result.access_token), false);

  await assert.rejects(
    service.exchangeAuthorizationCode({
      code,
      clientId: 'chatgpt-client',
      redirectUri: 'https://chatgpt.com/callback',
      codeVerifier: verifier
    }),
    error => error.oauthCode === 'invalid_grant'
  );
});

test('rotates refresh tokens and revokes the family if an old token is reused', async () => {
  const { now, models, service } = createHarness();
  const originalToken = 'original-refresh-token';
  const familyId = 'refresh-family-1';
  models.OAuthRefreshToken.records.push({
    tokenHash: hashOpaqueToken(originalToken),
    familyId,
    userId: 'user-1',
    clientId: 'chatgpt-client',
    audience: 'https://propard.site/api/mcp',
    scopes: ['profile.read'],
    expiresAt: new Date(now.getTime() + 86400000),
    usedAt: null,
    revokedAt: null
  });

  const rotated = await service.rotateRefreshToken({
    refreshToken: originalToken,
    clientId: 'chatgpt-client'
  });

  assert.ok(rotated.access_token);
  assert.ok(rotated.refresh_token);
  assert.notEqual(rotated.refresh_token, originalToken);

  await assert.rejects(
    service.rotateRefreshToken({
      refreshToken: originalToken,
      clientId: 'chatgpt-client'
    }),
    error => error.oauthCode === 'invalid_grant'
  );

  assert.ok(models.OAuthRefreshToken.records.every(record => record.revokedAt instanceof Date), JSON.stringify(models.OAuthRefreshToken.records.map(record => ({ familyId: record.familyId, usedAt: record.usedAt, revokedAt: record.revokedAt }))));
  assert.ok(models.OAuthAccessToken.records.every(record => record.revokedAt instanceof Date));
  assert.equal(models.OAuthAccessToken.records[0].familyId, familyId);
});

test('refuses refresh rotation when another token has already revoked the family', async () => {
  const { now, models, service } = createHarness();
  const refreshToken = 'active-refresh-token';
  models.OAuthRefreshToken.records.push({
    tokenHash: hashOpaqueToken(refreshToken),
    familyId: 'refresh-family-revoked',
    userId: 'user-1',
    clientId: 'chatgpt-client',
    audience: 'https://propard.site/api/mcp',
    scopes: ['profile.read'],
    expiresAt: new Date(now.getTime() + 86400000),
    usedAt: null,
    revokedAt: null
  });
  models.OAuthRefreshToken.records.push({
    tokenHash: hashOpaqueToken('previous-revoked-token'),
    familyId: 'refresh-family-revoked',
    userId: 'user-1',
    clientId: 'chatgpt-client',
    audience: 'https://propard.site/api/mcp',
    scopes: ['profile.read'],
    expiresAt: new Date(now.getTime() + 86400000),
    usedAt: new Date(now.getTime() - 1000),
    revokedAt: new Date(now.getTime() - 500)
  });

  await assert.rejects(
    service.rotateRefreshToken({ refreshToken, clientId: 'chatgpt-client' }),
    error => error.oauthCode === 'invalid_grant'
  );
  assert.equal(models.OAuthAccessToken.records.length, 0);
});
