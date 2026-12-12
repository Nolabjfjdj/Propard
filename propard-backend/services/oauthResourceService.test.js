const test = require('node:test');
const assert = require('node:assert/strict');
const { createOAuthResourceService, MCP_AUDIENCE } = require('./oauthResourceService');
const { hashOpaqueToken } = require('./oauthCrypto');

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

function createModel(records = []) {
  return {
    records,
    async findOne(filter) {
      return records.find(record => matches(record, filter)) || null;
    }
  };
}

function createHarness(overrides = {}) {
  const now = new Date('2026-12-12T12:00:00.000Z');
  const rawToken = 'a-valid-opaque-access-token-that-is-long-enough';
  const user = {
    _id: 'user-1',
    pendingDeletionAt: null,
    bannedAt: null,
    banExpiresAt: null
  };
  const models = {
    OAuthAccessToken: createModel([{
      tokenHash: hashOpaqueToken(rawToken),
      familyId: 'family-1',
      userId: 'user-1',
      clientId: 'client-1',
      audience: MCP_AUDIENCE,
      scopes: ['profile.read'],
      revokedAt: null,
      expiresAt: new Date(now.getTime() + 60000)
    }]),
    OAuthRefreshToken: createModel([{
      familyId: 'family-1',
      revokedAt: null
    }]),
    OAuthClient: createModel([{
      clientId: 'client-1',
      disabledAt: null
    }]),
    User: {
      findById: () => ({
        select: async () => overrides.user || user
      })
    },
    ...overrides.models
  };
  return {
    now,
    rawToken,
    models,
    service: createOAuthResourceService(models, { now: () => new Date(now) })
  };
}

test('authenticates an active MCP access token with its granted scopes', async () => {
  const { rawToken, service } = createHarness();

  const principal = await service.authenticateAccessToken(rawToken);

  assert.deepEqual(principal, {
    userId: 'user-1',
    clientId: 'client-1',
    scopes: ['profile.read'],
    audience: MCP_AUDIENCE,
    familyId: 'family-1'
  });
});

test('rejects access tokens after refresh-token family replay', async () => {
  const { rawToken, models, service, now } = createHarness();
  models.OAuthRefreshToken.records[0].revokedAt = new Date(now);

  assert.equal(await service.authenticateAccessToken(rawToken), null);
});

test('rejects disabled clients and accounts pending deletion or actively banned', async () => {
  const disabled = createHarness({
    models: {
      OAuthClient: createModel([{ clientId: 'client-1', disabledAt: new Date() }])
    }
  });
  assert.equal(await disabled.service.authenticateAccessToken(disabled.rawToken), null);

  const pending = createHarness({
    user: { _id: 'user-1', pendingDeletionAt: new Date(), bannedAt: null, banExpiresAt: null }
  });
  assert.equal(await pending.service.authenticateAccessToken(pending.rawToken), null);

  const banned = createHarness({
    user: { _id: 'user-1', pendingDeletionAt: null, bannedAt: new Date(), banExpiresAt: null }
  });
  assert.equal(await banned.service.authenticateAccessToken(banned.rawToken), null);
});

test('rejects expired tokens and tokens for another resource audience', async () => {
  const expired = createHarness();
  expired.models.OAuthAccessToken.records[0].expiresAt = new Date(expired.now.getTime() - 1);
  assert.equal(await expired.service.authenticateAccessToken(expired.rawToken), null);

  const wrongAudience = createHarness();
  wrongAudience.models.OAuthAccessToken.records[0].audience = 'https://other.example/mcp';
  assert.equal(await wrongAudience.service.authenticateAccessToken(wrongAudience.rawToken), null);
});
