const net = require('net');
const proxyaddr = require('proxy-addr');

function getTrustedCloudflareProxy() {
  const ranges = String(process.env.CLOUDFLARE_TRUSTED_PROXY_IPS || '')
    .split(',')
    .map(value => value.trim())
    .filter(Boolean);

  if (!ranges.length) return null;

  try {
    return proxyaddr.compile(ranges);
  } catch (error) {
    console.error('CLOUDFLARE_TRUSTED_PROXY_IPS invalide:', error.message);
    return null;
  }
}

function getClientIp(req) {
  const remoteAddress = req.socket?.remoteAddress || null;

  if (process.env.TRUST_CF_HEADERS === 'true') {
    const isTrustedCloudflare = getTrustedCloudflareProxy();

    if (remoteAddress && isTrustedCloudflare?.(remoteAddress, 0)) {
      const cloudflareIpv6 = req.get('cf-connecting-ipv6');
      if (typeof cloudflareIpv6 === 'string') {
        const normalized = cloudflareIpv6.trim();
        if (net.isIP(normalized) === 6) return normalized;
      }

      const cloudflareIp = req.get('cf-connecting-ip');
      if (typeof cloudflareIp === 'string') {
        const normalized = cloudflareIp.trim();
        if (net.isIP(normalized)) return normalized;
      }
    }
  }

  return typeof remoteAddress === 'string' && net.isIP(remoteAddress)
    ? remoteAddress
    : null;
}

module.exports = { getClientIp };
