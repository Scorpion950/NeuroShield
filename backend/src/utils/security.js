const { createHash } = require('crypto');
const net = require('net');

const PRIVATE_OR_LOOPBACK_IPV4 = [
  ['127.0.0.0', 8],
  ['10.0.0.0', 8],
  ['172.16.0.0', 12],
  ['192.168.0.0', 16],
  ['169.254.0.0', 16],
  ['100.64.0.0', 10], // Carrier-grade NAT / internal edge hops
];

const TRUSTED_PROXY_BLOCKLIST = new net.BlockList();
for (const [prefix, mask] of PRIVATE_OR_LOOPBACK_IPV4) {
  TRUSTED_PROXY_BLOCKLIST.addSubnet(prefix, mask, 'ipv4');
}
TRUSTED_PROXY_BLOCKLIST.addAddress('::1', 'ipv6');
TRUSTED_PROXY_BLOCKLIST.addSubnet('fc00::', 7, 'ipv6');
TRUSTED_PROXY_BLOCKLIST.addSubnet('fe80::', 10, 'ipv6');

function hashApiKey(rawKey) {
  return createHash('sha256').update(String(rawKey)).digest('hex');
}

function maskApiKey(prefix, last4) {
  const safePrefix = prefix || 'ns-';
  const safeLast4 = last4 || '••••';
  return `${safePrefix}••••••••••••••${safeLast4}`;
}

function parsePositiveInt(value, fallback, min = 1, max = 500) {
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed) || Number.isNaN(parsed)) return fallback;
  return Math.max(min, Math.min(max, parsed));
}

function safeJsonParse(value, fallback = {}) {
  if (value === null || value === undefined || value === '') return fallback;
  if (typeof value === 'object') return value;
  try {
    const parsed = JSON.parse(value);
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

function sanitizePromptText(value, maxLen = 500) {
  if (typeof value !== 'string') return '';
  return value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function redactSensitiveData(value) {
  if (typeof value !== 'string') return '';
  return value
    .replace(/-----BEGIN [\s\S]*?PRIVATE KEY-----[\s\S]*?-----END [\s\S]*?PRIVATE KEY-----/g, '[REDACTED_PRIVATE_KEY]')
    .replace(/\b(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?):\/\/[^\s]+/gi, '[REDACTED_CONNECTION_STRING]')
    .replace(/\b(?:AIza[\w-]{20,}|gh[pousr]_[\w]{20,}|sk-[\w-]{20,}|eyJ[\w-]+\.[\w-]+\.[\w-]+)\b/g, '[REDACTED_CREDENTIAL]')
    .replace(/\b(password|passwd|pwd|secret|token|api[ _-]?key|session[ _-]?id)\s+(?:is|equals)\s+[^\s,;]+/gi, '$1 [REDACTED]')
    .replace(/Bearer\s+[A-Za-z0-9._~+/-]+=*/gi, 'Bearer [REDACTED]')
    .replace(/\bns-[A-Za-z0-9_-]{16,}\b/g, '[REDACTED_API_KEY]')
    .replace(/\b(password|passwd|pwd|secret|token|api[_-]?key|authorization|cookie)\s*[:=]\s*([^\s,;]+)/gi, '$1=[REDACTED]');
}

function normalizeIp(value) {
  if (typeof value !== 'string') return null;
  let candidate = value.trim();
  if (!candidate || candidate.length > 64) return null;
  if (candidate.toLowerCase() === 'unknown') return null;

  // Strip surrounding brackets on [IPv6] or [IPv6]:port
  if (candidate.startsWith('[')) {
    const endBracket = candidate.indexOf(']');
    if (endBracket > 1) {
      candidate = candidate.slice(1, endBracket);
    }
  }

  // Strip IPv6 zone index (e.g., fe80::1%eth0)
  const zoneIdx = candidate.indexOf('%');
  if (zoneIdx !== -1) {
    candidate = candidate.slice(0, zoneIdx);
  }

  // Strip trailing :port from IPv4 addresses (e.g., 203.0.113.5:443)
  if (/^\d{1,3}(?:\.\d{1,3}){3}:\d{1,5}$/.test(candidate)) {
    candidate = candidate.slice(0, candidate.lastIndexOf(':'));
  }

  // Convert dotted IPv4-mapped IPv6 (::ffff:192.0.2.10) to canonical IPv4
  if (/^::ffff:\d{1,3}(?:\.\d{1,3}){3}$/i.test(candidate)) {
    candidate = candidate.slice(7);
  } else if (/^::ffff:[0-9a-f]{1,4}:[0-9a-f]{1,4}$/i.test(candidate)) {
    // Convert hex-form IPv4-mapped IPv6 (::ffff:c000:020a -> 192.0.2.10)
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

function parseValidatedForwardedChain(headerValue) {
  if (typeof headerValue !== 'string' || !headerValue.trim()) return null;
  const parts = headerValue.split(',').map((item) => item.trim()).filter(Boolean);
  if (parts.length === 0 || parts.length > 12) return null;

  const normalized = [];
  for (const part of parts) {
    const ip = normalizeIp(part);
    if (!ip) {
      // Reject malformed/tampered forwarding header chains containing non-IP tokens
      return null;
    }
    normalized.push(ip);
  }
  return normalized;
}

/**
 * Extracts client IP conservatively:
 * - Direct socket peer is always checked and normalized first.
 * - Forwarding headers are only consulted if deployment proxy trust is active AND either
 *   running behind Vercel edge (VERCEL runtime) or the immediate TCP peer is a private/loopback proxy.
 * - Walks X-Forwarded-For right-to-left skipping trusted proxy hops so client-injected leading IPs cannot spoof identity.
 * - Never fabricates an IP; returns { ip: null, source: 'unknown' } when indeterminable.
 */
function extractClientIp(req, options = {}) {
  const socketIp = normalizeIp(req?.socket?.remoteAddress || req?.connection?.remoteAddress || null);
  const headers = req?.headers || {};

  const isVercelRuntime = Boolean(options.isVercel ?? (process.env.VERCEL === '1' || process.env.VERCEL_ENV));
  const proxyTrustEnabled = Boolean(
    options.trustProxy ??
      (isVercelRuntime || process.env.TRUST_PROXY === '1' || Boolean(req?.app?.get?.('trust proxy')))
  );

  const canTrustForwarding = isVercelRuntime || (proxyTrustEnabled && isTrustedProxyPeer(socketIp));

  if (canTrustForwarding) {
    if (isVercelRuntime && headers['x-vercel-forwarded-for']) {
      const chain = parseValidatedForwardedChain(headers['x-vercel-forwarded-for']);
      if (chain?.length) {
        return { ip: chain[0], source: 'vercel_edge', proxyIp: socketIp };
      }
    }

    if (headers['x-forwarded-for']) {
      const chain = parseValidatedForwardedChain(headers['x-forwarded-for']);
      if (chain?.length) {
        for (let i = chain.length - 1; i >= 0; i -= 1) {
          if (!isTrustedProxyPeer(chain[i])) {
            return { ip: chain[i], source: 'trusted_proxy', proxyIp: socketIp };
          }
        }
        // All hops were internal/loopback proxies (e.g. local Vite proxy); use first hop
        return { ip: chain[0], source: 'trusted_proxy', proxyIp: socketIp };
      }
    }

    if (headers['x-real-ip']) {
      const realIp = normalizeIp(headers['x-real-ip']);
      if (realIp) {
        return { ip: realIp, source: 'trusted_proxy', proxyIp: socketIp };
      }
    }
  }

  if (socketIp) {
    return { ip: socketIp, source: 'direct_socket', proxyIp: null };
  }

  return { ip: null, source: 'unknown', proxyIp: null };
}

module.exports = {
  hashApiKey,
  maskApiKey,
  parsePositiveInt,
  safeJsonParse,
  sanitizePromptText,
  redactSensitiveData,
  normalizeIp,
  isTrustedProxyPeer,
  extractClientIp,
};
