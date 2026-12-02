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
  const trustedProxyAddress = typeof req.ip === 'string' ? req.ip.trim() : '';

  if (process.env.TRUST_CF_HEADERS === 'true') {
    const isTrustedCloudflare = getTrustedCloudflareProxy();

    if (trustedProxyAddress && isTrustedCloudflare?.(trustedProxyAddress, 0)) {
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

  return net.isIP(trustedProxyAddress) ? trustedProxyAddress : null;
}

module.exports = { getClientIp };
