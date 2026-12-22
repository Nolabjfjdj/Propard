const express = require('express');
const crypto = require('node:crypto');
const router = express.Router();

const OAuthClient = require('../models/OAuthClient');
const OAuthAuthorizationCode = require('../models/OAuthAuthorizationCode');
const OAuthAuthorizationRequest = require('../models/OAuthAuthorizationRequest');
const OAuthAccessToken = require('../models/OAuthAccessToken');
const OAuthRefreshToken = require('../models/OAuthRefreshToken');
const User = require('../models/User');

const authMiddleware = require('../middleware/auth');
const { createRateLimiter } = require('../middleware/rateLimit');
const { getClientIp } = require('../utils/clientIp');
const { generateOpaqueToken, hashOpaqueToken } = require('../services/oauthCrypto');
const { OAUTH_SUPPORTED_SCOPES } = require('../services/oauthScopes');
const { isAllowedOAuthRedirectUri } = require('../services/oauthRedirectUris');
const {
  createOAuthTokenService,
  parseScopeString,
  AUTHORIZATION_CODE_TTL_MS
} = require('../services/oauthTokenService');

const ISSUER = 'https://propard.site';
const RESOURCE = 'https://propard.site/api/mcp';
const SUPPORTED_SCOPES = OAUTH_SUPPORTED_SCOPES;
const OAUTH_CLIENT_TTL_MS = 30 * 24 * 60 * 60 * 1000;

OAuthClient.updateMany(
  { expiresAt: { $exists: false } },
  { $set: { expiresAt: new Date(Date.now() + OAUTH_CLIENT_TTL_MS), lastUsedAt: null } }
).catch(error => console.error('OAuth client TTL backfill failed:', error.message));

async function touchOAuthClient(clientId) {
  const now = new Date();
  await OAuthClient.updateOne(
    { clientId, disabledAt: null },
    { $set: { lastUsedAt: now, expiresAt: new Date(now.getTime() + OAUTH_CLIENT_TTL_MS) } }
  );
}
const TOKEN_SERVICE = createOAuthTokenService({
  OAuthClient,
  OAuthAuthorizationCode,
  OAuthAccessToken,
  OAuthRefreshToken
});

const registrationLimiter = createRateLimiter({
  windowMs: 60 * 60 * 1000,
  max: 10,
  keyFn: req => `oauth-register:${getClientIp(req) || 'unknown'}`,
  message: 'Trop de demandes d’enregistrement OAuth.'
});

const tokenLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 600,
  keyFn: req => `oauth-token:${getClientIp(req) || 'unknown'}`,
  message: 'Trop de demandes de jetons OAuth.'
});

const authorizationLimiter = createRateLimiter({
  windowMs: 10 * 60 * 1000,
  max: 30,
  keyFn: req => `oauth-authorize:${getClientIp(req) || 'unknown'}`,
  message: 'Trop de demandes d’autorisation OAuth.'
});

function noStore(res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Pragma', 'no-cache');
}

const parseScopes = parseScopeString;

function validRedirectUri(value) {
  if (typeof value !== 'string' || value.length > 2048) return false;

  try {
    const parsed = new URL(value);
    return (
      parsed.protocol === 'https:' &&
      !parsed.username &&
      !parsed.password &&
      !parsed.hash
    );
  } catch {
    return false;
  }
}

function redirectWithError(res, redirectUri, state, error) {
  const target = new URL(redirectUri);
  target.searchParams.set('error', error);
  if (state) target.searchParams.set('state', state);
  target.searchParams.set('iss', ISSUER);
  return res.redirect(302, target.toString());
}

router.get('/.well-known/oauth-authorization-server', (req, res) => {
  noStore(res);
  res.json({
    issuer: ISSUER,
    authorization_endpoint: `${ISSUER}/oauth/authorize`,
    token_endpoint: `${ISSUER}/oauth/token`,
    registration_endpoint: `${ISSUER}/oauth/register`,
    revocation_endpoint: `${ISSUER}/oauth/revoke`,
    response_types_supported: ['code'],
    response_modes_supported: ['query'],
    grant_types_supported: ['authorization_code', 'refresh_token'],
    token_endpoint_auth_methods_supported: ['none'],
    revocation_endpoint_auth_methods_supported: ['none'],
    code_challenge_methods_supported: ['S256'],
    scopes_supported: SUPPORTED_SCOPES,
    authorization_response_iss_parameter_supported: true
  });
});

router.get('/.well-known/oauth-protected-resource/api/mcp', (req, res) => {
  noStore(res);
  res.json({
    resource: RESOURCE,
    authorization_servers: [ISSUER],
    scopes_supported: SUPPORTED_SCOPES,
    bearer_methods_supported: ['header']
  });
});

router.post('/oauth/register', express.urlencoded({ extended: false, limit: '10kb' }), registrationLimiter, async (req, res) => {
  noStore(res);

  try {
    const body = req.body || {};
    const clientName = typeof body.client_name === 'string'
      ? body.client_name.trim()
      : '';

    const redirectUris = body.redirect_uris;
    const grantTypes = body.grant_types || ['authorization_code', 'refresh_token'];
    const responseTypes = body.response_types || ['code'];
    const authMethod = body.token_endpoint_auth_method || 'none';
    const scopes = body.scope ? parseScopes(body.scope) : SUPPORTED_SCOPES;

    if (
      !clientName ||
      clientName.length > 120 ||
      !Array.isArray(redirectUris) ||
      redirectUris.length < 1 ||
      redirectUris.length > 20 ||
      !redirectUris.every(uri => validRedirectUri(uri) && isAllowedOAuthRedirectUri(uri)) ||
      new Set(redirectUris).size !== redirectUris.length ||
      !Array.isArray(grantTypes) ||
      grantTypes.length !== 2 ||
      !grantTypes.includes('authorization_code') ||
      !grantTypes.includes('refresh_token') ||
      grantTypes.some(value => !['authorization_code', 'refresh_token'].includes(value)) ||
      !Array.isArray(responseTypes) ||
      responseTypes.length !== 1 ||
      responseTypes[0] !== 'code' ||
      authMethod !== 'none' ||
      !scopes
    ) {
      return res.status(400).json({ error: 'invalid_client_metadata' });
    }

    const clientId = generateOpaqueToken();

    await OAuthClient.create({
      clientId,
      clientName,
      redirectUris,
      tokenEndpointAuthMethod: 'none',
      grantTypes,
      responseTypes,
      scopes,
      disabledAt: null,
      lastUsedAt: null,
      expiresAt: new Date(Date.now() + OAUTH_CLIENT_TTL_MS)
    });

    return res.status(201).json({
      client_id: clientId,
      client_name: clientName,
      redirect_uris: redirectUris,
      grant_types: grantTypes,
      response_types: responseTypes,
      token_endpoint_auth_method: 'none',
      scope: scopes.join(' ')
    });
  } catch (error) {
    console.error('OAuth client registration failed:', error.message);
    return res.status(500).json({ error: 'server_error' });
  }
});

router.get('/oauth/authorize', authorizationLimiter, async (req, res) => {
  noStore(res);

  try {
    const {
      response_type: responseType,
      client_id: clientId,
      redirect_uri: redirectUri,
      scope,
      state,
      code_challenge: codeChallenge,
      code_challenge_method: challengeMethod,
      resource
    } = req.query;

    if (
      responseType !== 'code' ||
      typeof clientId !== 'string' ||
      !validRedirectUri(redirectUri) ||
      !isAllowedOAuthRedirectUri(redirectUri) ||
      typeof state !== 'string' ||
      state.length < 1 ||
      state.length > 512 ||
      typeof codeChallenge !== 'string' ||
      !/^[A-Za-z0-9_-]{43}$/.test(codeChallenge) ||
      challengeMethod !== 'S256' ||
      resource !== RESOURCE
    ) {
      return res.status(400).send('Requête OAuth invalide.');
    }

    const client = await OAuthClient.findOne({ clientId, disabledAt: null });
    if (
      !client ||
      !client.redirectUris.includes(redirectUri) ||
      !client.grantTypes.includes('authorization_code')
    ) {
      return res.status(400).send('Client OAuth invalide.');
    }

    const scopes = parseScopes(scope);
    if (!scopes || scopes.some(value => !client.scopes.includes(value))) {
      return redirectWithError(res, redirectUri, state, 'invalid_scope');
    }

    const requestId = generateOpaqueToken();
    const now = new Date();

    await OAuthAuthorizationRequest.create({
      requestHash: hashOpaqueToken(requestId),
      clientId,
      redirectUri,
      state,
      scopes,
      codeChallenge,
      codeChallengeMethod: 'S256',
      audience: RESOURCE,
      expiresAt: new Date(now.getTime() + 10 * 60 * 1000),
      consumedAt: null,
      createdAt: now
    });

    await touchOAuthClient(clientId);
    return res.redirect(302, `${ISSUER}/oauth/consent?request_id=${encodeURIComponent(requestId)}`);
  } catch (error) {
    console.error('OAuth authorization request failed:', error.message);
    return res.status(500).send('Impossible de démarrer la connexion OAuth.');
  }
});

router.get('/oauth/authorize/request/:requestId', authMiddleware, async (req, res) => {
  noStore(res);

  try {
    const requestId = req.params.requestId;
    if (typeof requestId !== 'string' || requestId.length > 512) {
      return res.status(400).json({ error: 'invalid_request' });
    }

    const request = await OAuthAuthorizationRequest.findOne({
      requestHash: hashOpaqueToken(requestId),
      consumedAt: null,
      expiresAt: { $gt: new Date() }
    });

    if (!request) return res.status(404).json({ error: 'request_expired' });

    const user = await User.findById(req.user.id).select('pendingDeletionAt');
    if (!user || user.pendingDeletionAt) {
      return res.status(403).json({ error: 'account_unavailable' });
    }

    const client = await OAuthClient.findOne({
      clientId: request.clientId,
      disabledAt: null
    });

    if (!client || !client.redirectUris.includes(request.redirectUri) || !isAllowedOAuthRedirectUri(request.redirectUri)) {
      return res.status(400).json({ error: 'invalid_client' });
    }

    return res.json({
      client_name: client.clientName,
      redirect_uri: request.redirectUri,
      redirect_uri_verified: isAllowedOAuthRedirectUri(request.redirectUri),
      scopes: request.scopes,
      expires_at: request.expiresAt
    });
  } catch (error) {
    console.error('OAuth authorization preview failed:', error.message);
    return res.status(500).json({ error: 'server_error' });
  }
});

router.post('/oauth/authorize/approve', authMiddleware, async (req, res) => {
  noStore(res);

  try {
    const requestId = req.body?.request_id;
    if (typeof requestId !== 'string' || requestId.length > 512) {
      return res.status(400).json({ error: 'invalid_request' });
    }

    const user = await User.findById(req.user.id).select('pendingDeletionAt');
    if (!user || user.pendingDeletionAt) {
      return res.status(403).json({ error: 'account_unavailable' });
    }

    const now = new Date();
    const request = await OAuthAuthorizationRequest.findOneAndUpdate(
      {
        requestHash: hashOpaqueToken(requestId),
        consumedAt: null,
        expiresAt: { $gt: now }
      },
      { $set: { consumedAt: now } },
      { new: true }
    );

    if (!request) return res.status(404).json({ error: 'request_expired' });

    const client = await OAuthClient.findOne({
      clientId: request.clientId,
      disabledAt: null
    });

    if (
      !client ||
      !client.redirectUris.includes(request.redirectUri) ||
      request.scopes.some(scope => !client.scopes.includes(scope))
    ) {
      return res.status(400).json({ error: 'invalid_client' });
    }

    const code = generateOpaqueToken();

    await OAuthAuthorizationCode.create({
      codeHash: hashOpaqueToken(code),
      userId: req.user.id,
      clientId: request.clientId,
      redirectUri: request.redirectUri,
      scopes: request.scopes,
      codeChallenge: request.codeChallenge,
      codeChallengeMethod: 'S256',
      audience: RESOURCE,
      expiresAt: new Date(now.getTime() + AUTHORIZATION_CODE_TTL_MS),
      consumedAt: null,
      createdAt: now
    });

    const target = new URL(request.redirectUri);
    target.searchParams.set('code', code);
    target.searchParams.set('state', request.state);
    target.searchParams.set('iss', ISSUER);

    return res.json({ redirect_url: target.toString() });
  } catch (error) {
    console.error('OAuth authorization approval failed:', error.message);
    return res.status(500).json({ error: 'server_error' });
  }
});

router.post('/oauth/authorize/deny', authMiddleware, async (req, res) => {
  noStore(res);

  try {
    const requestId = req.body?.request_id;
    if (typeof requestId !== 'string' || requestId.length > 512) {
      return res.status(400).json({ error: 'invalid_request' });
    }

    const now = new Date();
    const request = await OAuthAuthorizationRequest.findOneAndUpdate(
      {
        requestHash: hashOpaqueToken(requestId),
        consumedAt: null,
        expiresAt: { $gt: now }
      },
      { $set: { consumedAt: now } },
      { new: true }
    );

    if (!request) return res.status(404).json({ error: 'request_expired' });

    const target = new URL(request.redirectUri);
    target.searchParams.set('error', 'access_denied');
    target.searchParams.set('state', request.state);
    target.searchParams.set('iss', ISSUER);

    return res.json({ redirect_url: target.toString() });
  } catch (error) {
    console.error('OAuth authorization denial failed:', error.message);
    return res.status(500).json({ error: 'server_error' });
  }
});

const connectedAppsLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 30,
  keyFn: req => `oauth-connected-apps:${req.user?.id || getClientIp(req) || 'unknown'}`,
  message: 'Trop de modifications des applications connectées.'
});

router.get('/oauth/connected-apps', authMiddleware, connectedAppsLimiter, async (req, res) => {
  noStore(res);

  try {
    const now = new Date();
    const [activeAccessTokens, activeRefreshTokens] = await Promise.all([
      OAuthAccessToken.find({
        userId: req.user.id,
        revokedAt: null,
        expiresAt: { $gt: now }
      }).select('clientId createdAt expiresAt').lean(),
      OAuthRefreshToken.find({
        userId: req.user.id,
        revokedAt: null,
        expiresAt: { $gt: now }
      }).select('clientId createdAt expiresAt').lean()
    ]);

    const latestByClient = new Map();
    for (const token of [...activeAccessTokens, ...activeRefreshTokens]) {
      const current = latestByClient.get(token.clientId);
      if (!current) {
        latestByClient.set(token.clientId, {
          createdAt: token.createdAt,
          expiresAt: token.expiresAt
        });
        continue;
      }
      if (new Date(token.createdAt) < new Date(current.createdAt)) {
        current.createdAt = token.createdAt;
      }
      if (new Date(token.expiresAt) > new Date(current.expiresAt)) {
        current.expiresAt = token.expiresAt;
      }
    }

    const clientIds = [...latestByClient.keys()];
    const clients = clientIds.length
      ? await OAuthClient.find({ clientId: { $in: clientIds }, disabledAt: null })
        .select('clientId clientName')
        .lean()
      : [];
    const clientsById = new Map(clients.map(client => [client.clientId, client]));

    return res.json({
      apps: [...latestByClient.entries()]
        .filter(([clientId]) => clientsById.has(clientId))
        .map(([clientId, token]) => ({
          client_id: clientId,
          client_name: clientsById.get(clientId).clientName,
          connected_at: token.createdAt,
          expires_at: token.expiresAt
        }))
    });
  } catch (error) {
    console.error('OAuth connected apps listing failed:', error.message);
    return res.status(500).json({ error: 'server_error' });
  }
});

router.post('/oauth/connected-apps/:clientId/revoke', authMiddleware, connectedAppsLimiter, async (req, res) => {
  noStore(res);

  try {
    const clientId = req.params.clientId;
    if (typeof clientId !== 'string' || !clientId || clientId.length > 512) {
      return res.status(400).json({ error: 'invalid_client' });
    }

    const now = new Date();
    await Promise.all([
      OAuthRefreshToken.updateMany(
        { userId: req.user.id, clientId, revokedAt: null },
        { $set: { revokedAt: now } }
      ),
      OAuthAccessToken.updateMany(
        { userId: req.user.id, clientId, revokedAt: null },
        { $set: { revokedAt: now } }
      )
    ]);

    return res.json({ success: true });
  } catch (error) {
    console.error('OAuth connected app revocation failed:', error.message);
    return res.status(500).json({ error: 'server_error' });
  }
});

router.post('/oauth/token', express.urlencoded({ extended: false, limit: '10kb' }), tokenLimiter, async (req, res) => {
  noStore(res);

  try {
    const {
      grant_type: grantType,
      client_id: clientId
    } = req.body || {};

    if (typeof clientId !== 'string' || !clientId) {
      return res.status(400).json({ error: 'invalid_client' });
    }
    if (req.body.resource !== RESOURCE) {
      return res.status(400).json({ error: 'invalid_target' });
    }

    let tokens;

    if (grantType === 'authorization_code') {
      tokens = await TOKEN_SERVICE.exchangeAuthorizationCode({
        code: req.body.code,
        clientId,
        redirectUri: req.body.redirect_uri,
        codeVerifier: req.body.code_verifier
      });
    } else if (grantType === 'refresh_token') {
      tokens = await TOKEN_SERVICE.rotateRefreshToken({
        refreshToken: req.body.refresh_token,
        clientId
      });
    } else {
      return res.status(400).json({ error: 'unsupported_grant_type' });
    }

    await touchOAuthClient(clientId);
    return res.json(tokens);
  } catch (error) {
    const status = error.status || 400;
    return res.status(status).json({
      error: error.oauthCode || 'invalid_grant'
    });
  }
});

router.post('/oauth/revoke', express.urlencoded({ extended: false, limit: '10kb' }), tokenLimiter, async (req, res) => {
  noStore(res);

  try {
    const { token, client_id: clientId } = req.body || {};
    if (typeof token !== 'string' || typeof clientId !== 'string') {
      return res.status(200).end();
    }

    const client = await OAuthClient.findOne({ clientId, disabledAt: null });
    if (!client) return res.status(200).end();

    const tokenHash = hashOpaqueToken(token);
    const refresh = await OAuthRefreshToken.findOne({ tokenHash, clientId });

    if (refresh) {
      const now = new Date();
      await OAuthRefreshToken.updateMany(
        { familyId: refresh.familyId, revokedAt: null },
        { $set: { revokedAt: now } }
      );
      await OAuthAccessToken.updateMany(
        { familyId: refresh.familyId, revokedAt: null },
        { $set: { revokedAt: now } }
      );
      return res.status(200).end();
    }

    await OAuthAccessToken.updateOne(
      { tokenHash, clientId, revokedAt: null },
      { $set: { revokedAt: new Date() } }
    );

    return res.status(200).end();
  } catch (error) {
    console.error('OAuth token revocation failed:', error.message);
    return res.status(200).end();
  }
});

module.exports = router;
