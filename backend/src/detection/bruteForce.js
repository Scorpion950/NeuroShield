const config = require('../config/config');

const requestWindows = new Map();
const MAX_WINDOW_ENTRIES = 5000;

function pruneExpired(map, now, ttlMs) {
  if (map.size <= MAX_WINDOW_ENTRIES && Math.random() > 0.05) return;
  for (const [k, entry] of map.entries()) {
    if (now - entry.first > ttlMs) {
      map.delete(k);
    }
  }
  while (map.size > MAX_WINDOW_ENTRIES) {
    const oldestKey = map.keys().next().value;
    if (oldestKey === undefined) break;
    map.delete(oldestKey);
  }
}

function detectBruteForce(logEntry) {
  const { ip_address, username, status_code, endpoint, method } = logEntry;
  const isFailedLogin =
    endpoint &&
    (endpoint.includes('/login') || endpoint.includes('/auth') || endpoint.includes('/signin')) &&
    method === 'POST' &&
    (status_code === 401 || status_code === 403 || status_code === 400);

  if (!isFailedLogin) return null;

  const now = Date.now();
  pruneExpired(requestWindows, now, config.THREAT_THRESHOLDS.BRUTE_FORCE_WINDOW_MS);

  const key = `brute:${ip_address || 'unknown'}`;
  const window = requestWindows.get(key) || { count: 0, first: now, ips: new Set(), usernames: new Set() };

  if (now - window.first > config.THREAT_THRESHOLDS.BRUTE_FORCE_WINDOW_MS) {
    window.count = 0;
    window.first = now;
    window.ips = new Set();
    window.usernames = new Set();
  }

  window.count++;
  if (ip_address) window.ips.add(ip_address);
  if (username) window.usernames.add(username);
  requestWindows.set(key, window);

  if (window.count < config.THREAT_THRESHOLDS.BRUTE_FORCE_ATTEMPTS) return null;

  const displayIp = ip_address || 'Unknown';
  const severity = window.count >= 20 ? 'critical' : window.count >= 10 ? 'high' : 'medium';
  return {
    detected: true,
    attack_type: config.ATTACK_TYPES.BRUTE_FORCE,
    severity,
    title: `Brute Force Attack Detected - ${window.count} Failed Attempts`,
    description: `${window.count} consecutive failed login attempts detected from IP ${displayIp}${username ? ` targeting account "${username}"` : ''} within the last ${Math.round(config.THREAT_THRESHOLDS.BRUTE_FORCE_WINDOW_MS / 60000)} minutes.`,
    metadata: { attempt_count: window.count, unique_ips: [...window.ips], target_usernames: [...window.usernames] },
  };
}

function detectSuspiciousLogin(logEntry) {
  const { ip_address, username, status_code, endpoint, metadata } = logEntry;
  if (!endpoint || !endpoint.includes('/login')) return null;
  if (status_code !== 200) return null;

  const suspiciousCountries = ['CN', 'RU', 'KP', 'IR', 'SY'];
  let meta = {};
  if (metadata) {
    try {
      meta = typeof metadata === 'string' ? JSON.parse(metadata) : metadata;
    } catch {
      meta = {};
    }
  }
  const country = meta.country || '';
  const isNewDevice = Boolean(meta.new_device);
  const isNewLocation = Boolean(meta.new_location);
  const isVpn = Boolean(meta.vpn);
  const isTor = Boolean(meta.tor);

  const flags = [];
  if (suspiciousCountries.includes(country)) flags.push(`unusual country (${country})`);
  if (isNewDevice && isNewLocation) flags.push('new device from new location');
  if (isVpn) flags.push('VPN detected');
  if (isTor) flags.push('Tor exit node detected');

  const isHighConfidence = isTor || suspiciousCountries.includes(country);
  if (flags.length >= 2 || isHighConfidence) {
    const displayIp = ip_address || 'Unknown';
    const severity = isTor || (isVpn && suspiciousCountries.includes(country)) ? 'high' : 'medium';
    return {
      detected: true,
      attack_type: config.ATTACK_TYPES.SUSPICIOUS_LOGIN,
      severity,
      title: `Suspicious Login Detected for "${username || 'Unknown'}"`,
      description: `Successful login with suspicious indicators: ${flags.join(', ')}. IP: ${displayIp}, Account: ${username || 'Unknown'}.`,
      metadata: { flags, country, ip_address: ip_address || null, username },
    };
  }
  return null;
}

function detectExcessiveRequests(logEntry, windowMap) {
  const { ip_address, application_id } = logEntry;
  if (!ip_address) return null;

  const now = Date.now();
  pruneExpired(windowMap, now, config.THREAT_THRESHOLDS.API_ABUSE_WINDOW_MS);

  const key = `excess:${ip_address}:${application_id || 'global'}`;
  const window = windowMap.get(key) || { count: 0, first: now };

  if (now - window.first > config.THREAT_THRESHOLDS.API_ABUSE_WINDOW_MS) {
    window.count = 0;
    window.first = now;
  }

  window.count++;
  windowMap.set(key, window);

  if (window.count >= config.THREAT_THRESHOLDS.API_ABUSE_REQUESTS) {
    const elapsedSeconds = Math.max(1, (now - window.first) / 1000);
    const rps = Math.round(window.count / elapsedSeconds);
    const severity = window.count >= 200 ? 'critical' : window.count >= 100 ? 'high' : 'medium';
    return {
      detected: true,
      attack_type: config.ATTACK_TYPES.EXCESSIVE_REQUESTS,
      severity,
      title: `Excessive Request Rate from ${ip_address}`,
      description: `IP ${ip_address} has sent ${window.count} requests in ${Math.round(config.THREAT_THRESHOLDS.API_ABUSE_WINDOW_MS / 1000)}s (~${rps} req/s). Possible DDoS or automated scraping.`,
      metadata: { request_count: window.count, requests_per_second: rps, ip_address },
    };
  }
  return null;
}

module.exports = { detectBruteForce, detectSuspiciousLogin, detectExcessiveRequests, requestWindows, pruneExpired };
