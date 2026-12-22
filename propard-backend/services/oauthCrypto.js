const crypto = require('node:crypto');

const TOKEN_BYTES = 32;
const PKCE_VERIFIER_PATTERN = /^[A-Za-z0-9._~-]{43,128}$/;
const PKCE_CHALLENGE_PATTERN = /^[A-Za-z0-9_-]{43}$/;

function generateOpaqueToken() {
  return crypto.randomBytes(TOKEN_BYTES).toString('base64url');
}

function hashOpaqueToken(token) {
  if (typeof token !== 'string' || token.length < 1 || token.length > 512) {
    throw new TypeError('OAuth token invalide.');
  }

  return crypto.createHash('sha256').update(token, 'utf8').digest('hex');
}

function createPkceChallenge(verifier) {
  if (typeof verifier !== 'string' || !PKCE_VERIFIER_PATTERN.test(verifier)) {
    throw new TypeError('PKCE code_verifier invalide.');
  }

  return crypto.createHash('sha256').update(verifier, 'ascii').digest('base64url');
}

function verifyPkceChallenge(verifier, challenge, method = 'S256') {
  if (
    method !== 'S256' ||
    typeof verifier !== 'string' ||
    !PKCE_VERIFIER_PATTERN.test(verifier) ||
    typeof challenge !== 'string' ||
    !PKCE_CHALLENGE_PATTERN.test(challenge)
  ) {
    return false;
  }

  const expected = Buffer.from(createPkceChallenge(verifier), 'ascii');
  const received = Buffer.from(challenge, 'ascii');

  return expected.length === received.length && crypto.timingSafeEqual(expected, received);
}

module.exports = {
  generateOpaqueToken,
  hashOpaqueToken,
  createPkceChallenge,
  verifyPkceChallenge
};
