const test = require('node:test');
const assert = require('node:assert/strict');
const { getClientIp } = require('../utils/clientIp');

const originalTrust = process.env.TRUST_CF_HEADERS;
const originalToken = process.env.CLOUDFLARE_ORIGIN_TOKEN;
const secret = 'test-cloudflare-origin-token-that-is-long-enough';

function makeRequest(headers = {}, ip = '10.197.165.177') {
  return {
    ip,
    get(name) {
      return headers[name.toLowerCase()];
    }
  };
}

test('uses the Cloudflare client IP when the origin token matches', () => {
  process.env.TRUST_CF_HEADERS = 'true';
  process.env.CLOUDFLARE_ORIGIN_TOKEN = secret;

  const req = makeRequest({
    'x-propard-origin-token': secret,
    'cf-connecting-ip': '203.0.113.42'
  });

  assert.equal(getClientIp(req), '203.0.113.42');
});

test('does not trust Cloudflare headers when the origin token is wrong', () => {
  process.env.TRUST_CF_HEADERS = 'true';
  process.env.CLOUDFLARE_ORIGIN_TOKEN = secret;

  const req = makeRequest({
    'x-propard-origin-token': 'wrong-token',
    'cf-connecting-ip': '203.0.113.42'
  });

  assert.equal(getClientIp(req), '10.197.165.177');
});

test('does not trust Cloudflare headers when the origin token is missing', () => {
  process.env.TRUST_CF_HEADERS = 'true';
  process.env.CLOUDFLARE_ORIGIN_TOKEN = secret;

  const req = makeRequest({
    'cf-connecting-ip': '203.0.113.42'
  });

  assert.equal(getClientIp(req), '10.197.165.177');
});

test('ignores invalid Cloudflare IP values even with a valid origin token', () => {
  process.env.TRUST_CF_HEADERS = 'true';
  process.env.CLOUDFLARE_ORIGIN_TOKEN = secret;

  const req = makeRequest({
    'x-propard-origin-token': secret,
    'cf-connecting-ip': 'not-an-ip'
  });

  assert.equal(getClientIp(req), '10.197.165.177');
});

test('returns null when neither a trusted Cloudflare IP nor a valid fallback exists', () => {
  process.env.TRUST_CF_HEADERS = 'true';
  process.env.CLOUDFLARE_ORIGIN_TOKEN = secret;

  const req = makeRequest({
    'x-propard-origin-token': secret,
    'cf-connecting-ip': 'not-an-ip'
  }, 'not-an-ip');

  assert.equal(getClientIp(req), null);
});

test('does not trust Cloudflare headers when the feature is disabled', () => {
  process.env.TRUST_CF_HEADERS = 'false';
  process.env.CLOUDFLARE_ORIGIN_TOKEN = secret;

  const req = makeRequest({
    'x-propard-origin-token': secret,
    'cf-connecting-ip': '203.0.113.42'
  });

  assert.equal(getClientIp(req), '10.197.165.177');
});

test.after(() => {
  if (originalTrust === undefined) delete process.env.TRUST_CF_HEADERS;
  else process.env.TRUST_CF_HEADERS = originalTrust;

  if (originalToken === undefined) delete process.env.CLOUDFLARE_ORIGIN_TOKEN;
  else process.env.CLOUDFLARE_ORIGIN_TOKEN = originalToken;
});
