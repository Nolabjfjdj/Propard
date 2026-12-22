const OAUTH_SUPPORTED_SCOPES = Object.freeze([
  'profile.read',
  'friends.read',
  'friend_requests.read',
  'groups.read',
  'knowledge.read',
  'offline_access'
]);

const OAUTH_ALLOWED_SCOPES = new Set(OAUTH_SUPPORTED_SCOPES);

module.exports = {
  OAUTH_SUPPORTED_SCOPES,
  OAUTH_ALLOWED_SCOPES
};
