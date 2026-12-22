async function revokeOAuthTokensForUser(userId, models = {}) {
  const OAuthAccessToken = models.OAuthAccessToken || require('../models/OAuthAccessToken');
  const OAuthRefreshToken = models.OAuthRefreshToken || require('../models/OAuthRefreshToken');
  const now = new Date();

  await Promise.all([
    OAuthAccessToken.updateMany(
      { userId, revokedAt: null },
      { $set: { revokedAt: now } }
    ),
    OAuthRefreshToken.updateMany(
      { userId, revokedAt: null },
      { $set: { revokedAt: now } }
    )
  ]);
}

async function revokeAllSessions(user, models = {}) {
  user.sessionVersion = (user.sessionVersion || 0) + 1;
  user.activeSessions = [];
  await revokeOAuthTokensForUser(user._id, models);
  return user;
}

module.exports = { revokeAllSessions, revokeOAuthTokensForUser };
