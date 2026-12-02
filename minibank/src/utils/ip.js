const net = require('net');

const PRIVATE_OR_LOOPBACK_IPV4 = [
  ['127.0.0.0', 8],
  ['10.0.0.0', 8],
  ['172.16.0.0', 12],
  ['192.168.0.0', 16],
  ['169.254.0.0', 16],
  ['100.64.0.0', 10],
];

const TRUSTED_PROXY_BLOCKLIST = new net.BlockList();
for (const [prefix, mask] of PRIVATE_OR_LOOPBACK_IPV4) {
  TRUSTED_PROXY_BLOCKLIST.addSubnet(prefix, mask, 'ipv4');
}
TRUSTED_PROXY_BLOCKLIST.addAddress('::1', 'ipv6');
TRUSTED_PROXY_BLOCKLIST.addSubnet('fc00::', 7, 'ipv6');
TRUSTED_PROXY_BLOCKLIST.addSubnet('fe80::', 10, 'ipv6');

function normalizeIp(value) {
  if (typeof value !== 'string') return null;
  let candidate = value.trim();
  if (!candidate || candidate.length > 64 || candidate.toLowerCase() === 'unknown') return null;

  if (candidate.startsWith('[')) {
    const endBracket = candidate.indexOf(']');
    if (endBracket > 1) candidate = candidate.slice(1, endBracket);
  }
  const zoneIdx = candidate.indexOf('%');
  if (zoneIdx !== -1) candidate = candidate.slice(0, zoneIdx);
  if (/^\d{1,3}(?:\.\d{1,3}){3}:\d{1,5}$/.test(candidate)) {
    candidate = candidate.slice(0, candidate.lastIndexOf(':'));
  }
  if (/^::ffff:\d{1,3}(?:\.\d{1,3}){3}$/i.test(candidate)) {
    candidate = candidate.slice(7);
  } else if (/^::ffff:[0-9a-f]{1,4}:[0-9a-f]{1,4}$/i.test(candidate)) {
    const parts = candidate.slice(7).split(':');
    const hi = parseInt(parts[0], 16);
    const lo = parseInt(parts[1], 16);
    if (Number.isInteger(hi) && Number.isInteger(lo)) {
      candidate = `${(hi >> 8) & 255}.${hi & 255}.${(lo >> 8) & 255}.${lo & 255}`;
    }
  }

  const version = net.isIP(candidate);
  if (version === 0) return null;
  return version === 6 ? candidate.toLowerCase() : candidate;
}

function isTrustedProxyPeer(rawIp) {
  const ip = normalizeIp(rawIp);
  if (!ip) return false;
  const version = net.isIP(ip);
  if (version === 4) return TRUSTED_PROXY_BLOCKLIST.check(ip, 'ipv4');
  if (version === 6) return TRUSTED_PROXY_BLOCKLIST.check(ip, 'ipv6');
  return false;
}

function extractClientIp(req) {
  const socketIp = normalizeIp(req?.socket?.remoteAddress || req?.connection?.remoteAddress || null);
  const headers = req?.headers || {};
  const isVercel = Boolean(process.env.VERCEL === '1' || process.env.VERCEL_ENV);
  const proxyTrust = Boolean(isVercel || process.env.TRUST_PROXY === '1' || req?.app?.get?.('trust proxy'));

  if (isVercel || (proxyTrust && isTrustedProxyPeer(socketIp))) {
    if (typeof headers['x-forwarded-for'] === 'string' && headers['x-forwarded-for'].trim()) {
      const tokens = headers['x-forwarded-for'].split(',').map((s) => s.trim()).filter(Boolean);
      const valid = tokens.map(normalizeIp);
      if (valid.length && valid.every(Boolean)) {
        for (let i = valid.length - 1; i >= 0; i -= 1) {
          if (!isTrustedProxyPeer(valid[i])) return { ip: valid[i], source: 'trusted_proxy' };
        }
        return { ip: valid[0], source: 'trusted_proxy' };
      }
    }
    const realIp = normalizeIp(headers['x-real-ip']);
    if (realIp) return { ip: realIp, source: 'trusted_proxy' };
  }

  if (socketIp) return { ip: socketIp, source: 'direct_socket' };
  return { ip: null, source: 'unknown' };
}

module.exports = { normalizeIp, extractClientIp };
