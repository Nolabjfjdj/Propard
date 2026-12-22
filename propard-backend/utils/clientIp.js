const net = require('net');
const { timingSafeEqual } = require('crypto');

const ORIGIN_TOKEN_HEADER = 'x-propard-origin-token';

function getHeader(req, name) {
  if (typeof req.get === 'function') {
    return req.get(name);
  }

  return req.headers?.[name.toLowerCase()];
}

function hasTrustedCloudflareOrigin(req) {
  if (process.env.TRUST_CF_HEADERS !== 'true') return false;

  const expectedToken = process.env.CLOUDFLARE_ORIGIN_TOKEN;
  const receivedToken = getHeader(req, ORIGIN_TOKEN_HEADER);

  if (
    typeof expectedToken !== 'string' ||
    Buffer.byteLength(expectedToken, 'utf8') < 32 ||
    typeof receivedToken !== 'string'
  ) {
    return false;
  }

  const expected = Buffer.from(expectedToken, 'utf8');
  const received = Buffer.from(receivedToken, 'utf8');

  return expected.length === received.length && timingSafeEqual(expected, received);
}

function getClientIp(req) {
  if (hasTrustedCloudflareOrigin(req)) {
    const cloudflareIpv6 = getHeader(req, 'cf-connecting-ipv6');
    if (typeof cloudflareIpv6 === 'string') {
      const normalized = cloudflareIpv6.trim();
      if (net.isIP(normalized) === 6) return normalized;
    }

    const cloudflareIp = getHeader(req, 'cf-connecting-ip');
    if (typeof cloudflareIp === 'string') {
      const normalized = cloudflareIp.trim();
      if (net.isIP(normalized)) return normalized;
    }
  }

  const fallbackIp = typeof req.ip === 'string' ? req.ip.trim() : '';
  return net.isIP(fallbackIp) ? fallbackIp : null;
}

module.exports = { getClientIp };
