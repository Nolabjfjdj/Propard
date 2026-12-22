const DEFAULT_CHATGPT_REDIRECT_URI = 'https://chatgpt.com/connector_platform_oauth_redirect';

function getAllowedOAuthRedirectUris() {
  const configured = String(process.env.OAUTH_ALLOWED_REDIRECT_URIS || '')
    .split(',')
    .map(value => value.trim())
    .filter(Boolean);

  return new Set([DEFAULT_CHATGPT_REDIRECT_URI, ...configured]);
}

function isAllowedOAuthRedirectUri(value) {
  return typeof value === 'string' && getAllowedOAuthRedirectUris().has(value);
}

module.exports = {
  DEFAULT_CHATGPT_REDIRECT_URI,
  getAllowedOAuthRedirectUris,
  isAllowedOAuthRedirectUri
};
