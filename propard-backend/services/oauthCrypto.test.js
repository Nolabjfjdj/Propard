const test = require('node:test');
const assert = require('node:assert/strict');
const {
  generateOpaqueToken,
  hashOpaqueToken,
  createPkceChallenge,
  verifyPkceChallenge
} = require('./oauthCrypto');

test('generates opaque URL-safe tokens with sufficient entropy', () => {
  const first = generateOpaqueToken();
  const second = generateOpaqueToken();

  assert.match(first, /^[A-Za-z0-9_-]{43}$/);
  assert.notEqual(first, second);
});

test('hashes tokens deterministically without returning the raw token', () => {
  const token = generateOpaqueToken();
  const hash = hashOpaqueToken(token);

  assert.match(hash, /^[a-f0-9]{64}$/);
  assert.equal(hashOpaqueToken(token), hash);
  assert.notEqual(hash, token);
});

test('rejects invalid token input before hashing', () => {
  for (const token of ['', null, undefined, 42, 'x'.repeat(513)]) {
    assert.throws(() => hashOpaqueToken(token), TypeError);
  }
});

test('creates the RFC 7636 S256 challenge', () => {
  const verifier = 'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk';

  assert.equal(
    createPkceChallenge(verifier),
    'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM'
  );
});

test('verifies a valid S256 PKCE challenge', () => {
  const verifier = 'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk';
  const challenge = createPkceChallenge(verifier);

  assert.equal(verifyPkceChallenge(verifier, challenge), true);
  assert.equal(verifyPkceChallenge(verifier, challenge, 'plain'), false);
  assert.equal(verifyPkceChallenge(verifier + 'x', challenge), false);
});

test('rejects malformed PKCE verifiers and challenges', () => {
  const validVerifier = 'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk';

  assert.throws(() => createPkceChallenge('too-short'), TypeError);
  assert.throws(() => createPkceChallenge('a'.repeat(129)), TypeError);
  assert.throws(() => createPkceChallenge('a'.repeat(42) + '+'), TypeError);

  assert.equal(verifyPkceChallenge(validVerifier, 'invalid'), false);
  assert.equal(verifyPkceChallenge(null, 'a'.repeat(43)), false);
  assert.equal(verifyPkceChallenge(validVerifier, 'a'.repeat(43)), false);
});
