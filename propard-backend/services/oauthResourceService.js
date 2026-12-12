const { hashOpaqueToken } = require('./oauthCrypto');

const MCP_AUDIENCE = 'https://propard.site/api/mcp';

function createOAuthResourceService(models, options = {}) {
  const now = options.now || (() => new Date());
  const {
    OAuthAccessToken,
    OAuthRefreshToken,
    OAuthClient,
    User
  } = models;

  if (!OAuthAccessToken || !OAuthRefreshToken || !OAuthClient || !User) {
    throw new TypeError('Les modèles OAuth et User sont requis.');
  }

  async function authenticateAccessToken(rawToken) {
    if (typeof rawToken !== 'string' || rawToken.length < 32 || rawToken.length > 512) {
      return null;
    }

    const timestamp = now();
    const token = await OAuthAccessToken.findOne({
      tokenHash: hashOpaqueToken(rawToken),
      audience: MCP_AUDIENCE,
      revokedAt: null,
      expiresAt: { $gt: timestamp }
    });

    if (!token || !token.familyId || !token.userId) return null;

    const revokedFamilyToken = await OAuthRefreshToken.findOne({
      familyId: token.familyId,
      revokedAt: { $ne: null }
    });

    if (revokedFamilyToken) return null;

    const client = await OAuthClient.findOne({
      clientId: token.clientId,
      disabledAt: null
    });

    if (!client) return null;

    const user = await User.findById(token.userId).select(
      '_id pendingDeletionAt bannedAt banExpiresAt'
    );

    if (
      !user ||
      user.pendingDeletionAt ||
      (user.bannedAt && (!user.banExpiresAt || user.banExpiresAt > timestamp))
    ) {
      return null;
    }

    return {
      userId: user._id.toString(),
      clientId: token.clientId,
      scopes: Array.isArray(token.scopes) ? token.scopes : [],
      audience: token.audience,
      familyId: token.familyId
    };
  }

  return { authenticateAccessToken };
}

module.exports = {
  createOAuthResourceService,
  MCP_AUDIENCE
};
