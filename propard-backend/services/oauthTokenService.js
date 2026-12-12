const crypto = require('node:crypto');
const {
  generateOpaqueToken,
  hashOpaqueToken,
  verifyPkceChallenge
} = require('./oauthCrypto');

const ACCESS_TOKEN_TTL_MS = 60 * 60 * 1000;
const REFRESH_TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const AUTHORIZATION_CODE_TTL_MS = 5 * 60 * 1000;
const MCP_AUDIENCE = 'https://propard.site/api/mcp';

const ALLOWED_SCOPES = new Set([
  'profile.read',
  'friends.read',
  'groups.read',
  'offline_access'
]);

function oauthError(code, status = 400) {
  const error = new Error(code);
  error.oauthCode = code;
  error.status = status;
  return error;
}

function normalizeScopes(scopes) {
  if (!Array.isArray(scopes) || scopes.length === 0 || scopes.length > ALLOWED_SCOPES.size) {
    throw oauthError('invalid_scope');
  }

  const normalized = [...new Set(scopes)];
  if (normalized.length !== scopes.length || normalized.some(scope => !ALLOWED_SCOPES.has(scope))) {
    throw oauthError('invalid_scope');
  }

  return normalized;
}

function parseScopeString(value) {
  if (typeof value !== 'string') return null;
  try {
    return normalizeScopes(value.trim().split(/\s+/).filter(Boolean));
  } catch {
    return null;
  }
}

function createOAuthTokenService(models, options = {}) {
  const now = options.now || (() => new Date());
  const randomToken = options.generateOpaqueToken || generateOpaqueToken;
  const hashToken = options.hashOpaqueToken || hashOpaqueToken;

  const {
    OAuthClient,
    OAuthAuthorizationCode,
    OAuthAccessToken,
    OAuthRefreshToken
  } = models;

  if (!OAuthClient || !OAuthAuthorizationCode || !OAuthAccessToken || !OAuthRefreshToken) {
    throw new TypeError('Les quatre modèles OAuth sont requis.');
  }

  async function findActiveClient(clientId, redirectUri) {
    if (typeof clientId !== 'string' || !clientId || typeof redirectUri !== 'string' || !redirectUri) {
      throw oauthError('invalid_client');
    }

    const client = await OAuthClient.findOne({ clientId, disabledAt: null });
    if (
      !client ||
      !Array.isArray(client.redirectUris) ||
      !client.redirectUris.includes(redirectUri) ||
      !Array.isArray(client.grantTypes) ||
      !client.grantTypes.includes('authorization_code')
    ) {
      throw oauthError('invalid_client');
    }

    return client;
  }

  async function issueTokens({ userId, clientId, audience, scopes }) {
    const issuedAt = now();
    const accessToken = randomToken();
    const refreshToken = randomToken();
    const refreshFamilyId = crypto.randomUUID();

    await OAuthAccessToken.create({
      tokenHash: hashToken(accessToken),
      familyId: refreshFamilyId,
      userId,
      clientId,
      audience,
      scopes,
      revokedAt: null,
      expiresAt: new Date(issuedAt.getTime() + ACCESS_TOKEN_TTL_MS),
      createdAt: issuedAt
    });

    await OAuthRefreshToken.create({
      tokenHash: hashToken(refreshToken),
      familyId: refreshFamilyId,
      userId,
      clientId,
      audience,
      scopes,
      expiresAt: new Date(issuedAt.getTime() + REFRESH_TOKEN_TTL_MS),
      createdAt: issuedAt
    });

    return {
      access_token: accessToken,
      token_type: 'Bearer',
      expires_in: ACCESS_TOKEN_TTL_MS / 1000,
      refresh_token: refreshToken,
      scope: scopes.join(' ')
    };
  }

  async function exchangeAuthorizationCode({ code, clientId, redirectUri, codeVerifier }) {
    if (typeof code !== 'string' || code.length < 1 || code.length > 512) {
      throw oauthError('invalid_grant');
    }

    const client = await findActiveClient(clientId, redirectUri);

    const timestamp = now();
    const codeHash = hashToken(code);
    const codeRecord = await OAuthAuthorizationCode.findOne({
      codeHash,
      clientId,
      redirectUri,
      consumedAt: null,
      expiresAt: { $gt: timestamp }
    });

    if (!codeRecord || codeRecord.audience !== MCP_AUDIENCE) {
      throw oauthError('invalid_grant');
    }

    const scopes = normalizeScopes(codeRecord.scopes);
    if (scopes.some(scope => !client.scopes?.includes(scope))) {
      throw oauthError('invalid_scope');
    }

    if (
      codeRecord.codeChallengeMethod !== 'S256' ||
      !verifyPkceChallenge(codeVerifier, codeRecord.codeChallenge, 'S256')
    ) {
      throw oauthError('invalid_grant');
    }

    const consumed = await OAuthAuthorizationCode.findOneAndUpdate(
      {
        codeHash,
        clientId,
        redirectUri,
        codeChallenge: codeRecord.codeChallenge,
        codeChallengeMethod: 'S256',
        consumedAt: null,
        expiresAt: { $gt: timestamp }
      },
      { $set: { consumedAt: timestamp } },
      { new: true }
    );

    if (!consumed) throw oauthError('invalid_grant');

    return issueTokens({
      userId: consumed.userId,
      clientId,
      audience: consumed.audience,
      scopes
    });
  }

  async function rotateRefreshToken({ refreshToken, clientId }) {
    if (typeof refreshToken !== 'string' || refreshToken.length < 1 || refreshToken.length > 512) {
      throw oauthError('invalid_grant');
    }

    const client = await OAuthClient.findOne({ clientId, disabledAt: null });
    if (!client || !Array.isArray(client.grantTypes) || !client.grantTypes.includes('refresh_token')) {
      throw oauthError('invalid_client');
    }

    const tokenHash = hashToken(refreshToken);
    const timestamp = now();
    const previous = await OAuthRefreshToken.findOneAndUpdate(
      {
        tokenHash,
        clientId,
        usedAt: null,
        revokedAt: null,
        expiresAt: { $gt: timestamp }
      },
      { $set: { usedAt: timestamp } },
      { new: true }
    );

    if (!previous) {
      const existing = await OAuthRefreshToken.findOne({ tokenHash, clientId });
      if (existing?.usedAt) {
        await OAuthRefreshToken.updateMany(
          { familyId: existing.familyId, revokedAt: null },
          { $set: { revokedAt: timestamp } }
        );
        await OAuthAccessToken.updateMany(
          { familyId: existing.familyId, revokedAt: null },
          { $set: { revokedAt: timestamp } }
        );
      }
      throw oauthError('invalid_grant');
    }

    const revokedFamilyToken = await OAuthRefreshToken.findOne({
      familyId: previous.familyId,
      revokedAt: { $ne: null }
    });
    if (revokedFamilyToken) {
      await OAuthRefreshToken.updateMany(
        { familyId: previous.familyId, revokedAt: null },
        { $set: { revokedAt: timestamp } }
      );
      await OAuthAccessToken.updateMany(
        { familyId: previous.familyId, revokedAt: null },
        { $set: { revokedAt: timestamp } }
      );
      throw oauthError('invalid_grant');
    }

    if (previous.audience !== MCP_AUDIENCE) throw oauthError('invalid_grant');
    const refreshScopes = normalizeScopes(previous.scopes);
    if (refreshScopes.some(scope => !client.scopes?.includes(scope))) throw oauthError('invalid_scope');

    const nextRefreshToken = randomToken();
    const nextHash = hashToken(nextRefreshToken);
    const accessToken = randomToken();

    await OAuthAccessToken.create({
      tokenHash: hashToken(accessToken),
      familyId: previous.familyId,
      userId: previous.userId,
      clientId: previous.clientId,
      audience: previous.audience,
      scopes: refreshScopes,
      revokedAt: null,
      expiresAt: new Date(timestamp.getTime() + ACCESS_TOKEN_TTL_MS),
      createdAt: timestamp
    });

    await OAuthRefreshToken.create({
      tokenHash: nextHash,
      familyId: previous.familyId,
      userId: previous.userId,
      clientId: previous.clientId,
      audience: previous.audience,
      scopes: previous.scopes,
      expiresAt: new Date(timestamp.getTime() + REFRESH_TOKEN_TTL_MS),
      createdAt: timestamp
    });

    await OAuthRefreshToken.updateOne(
      { tokenHash, clientId, usedAt: timestamp },
      { $set: { replacedByHash: nextHash } }
    );

    return {
      access_token: accessToken,
      token_type: 'Bearer',
      expires_in: ACCESS_TOKEN_TTL_MS / 1000,
      refresh_token: nextRefreshToken,
      scope: refreshScopes.join(' ')
    };
  }

  return {
    findActiveClient,
    exchangeAuthorizationCode,
    rotateRefreshToken
  };
}

module.exports = {
  createOAuthTokenService,
  normalizeScopes,
  parseScopeString,
  ACCESS_TOKEN_TTL_MS,
  REFRESH_TOKEN_TTL_MS,
  AUTHORIZATION_CODE_TTL_MS
};
