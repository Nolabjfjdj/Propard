const test = require('node:test');
const assert = require('node:assert/strict');
const {
  DEFAULT_CHATGPT_REDIRECT_URI,
  isAllowedOAuthRedirectUri
} = require('./oauthRedirectUris');

test('allows the stable ChatGPT OAuth callback', () => {
  assert.equal(isAllowedOAuthRedirectUri(DEFAULT_CHATGPT_REDIRECT_URI), true);
});

test('rejects unregistered and lookalike redirect URIs', () => {
  assert.equal(isAllowedOAuthRedirectUri('https://chatgpt.com.attacker.example/callback'), false);
  assert.equal(isAllowedOAuthRedirectUri('https://attacker.example/callback'), false);
  assert.equal(isAllowedOAuthRedirectUri('http://chatgpt.com/callback'), false);
});

test('accepts only exact additional redirect URIs from configuration', () => {
  const previous = process.env.OAUTH_ALLOWED_REDIRECT_URIS;
  process.env.OAUTH_ALLOWED_REDIRECT_URIS = 'https://example.com/oauth/callback';
  try {
    assert.equal(isAllowedOAuthRedirectUri('https://example.com/oauth/callback'), true);
    assert.equal(isAllowedOAuthRedirectUri('https://example.com/oauth/callback/extra'), false);
  } finally {
    if (previous === undefined) delete process.env.OAUTH_ALLOWED_REDIRECT_URIS;
    else process.env.OAUTH_ALLOWED_REDIRECT_URIS = previous;
  }
});
