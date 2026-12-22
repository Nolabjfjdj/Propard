const crypto = require('crypto');
const SecurityIpLog = require('../models/SecurityIpLog');
const { getClientIp } = require('../utils/clientIp');

const RETENTION_DAYS = 180;

function getKey(name) {
  const value = process.env[name];
  if (typeof value !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(value)) {
    throw new Error(name + ' must be a 32-byte base64url secret');
  }
  const key = Buffer.from(value, 'base64url');
  if (key.length !== 32) throw new Error(name + ' must decode to 32 bytes');
  return key;
}

function encryptIp(ip) {
  const key = getKey('IP_LOG_ENCRYPTION_KEY');
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const ciphertext = Buffer.concat([cipher.update(ip, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, ciphertext]).toString('base64url');
}

function fingerprintIp(ip) {
  return crypto.createHmac('sha256', getKey('IP_LOG_HMAC_KEY')).update(ip).digest('hex');
}

function decryptIp(value) {
  try {
    const key = getKey('IP_LOG_ENCRYPTION_KEY');
    const payload = Buffer.from(value, 'base64url');
    if (payload.length < 29) return null;
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, payload.subarray(0, 12));
    decipher.setAuthTag(payload.subarray(12, 28));
    return Buffer.concat([
      decipher.update(payload.subarray(28)),
      decipher.final()
    ]).toString('utf8');
  } catch {
    return null;
  }
}

async function recordSecurityIp(userId, req, eventType) {
  const ip = getClientIp(req);
  if (!ip) {
    console.info(JSON.stringify({
      event: 'security_ip_log_skipped',
      userId: String(userId),
      reason: 'client_ip_unavailable',
      eventType
    }));
    return false;
  }

  const createdAt = new Date();
  const expiresAt = new Date(createdAt.getTime() + RETENTION_DAYS * 24 * 60 * 60 * 1000);
  const fingerprint = fingerprintIp(ip);
  const entry = await SecurityIpLog.create({
    userId,
    eventType,
    encryptedIp: encryptIp(ip),
    ipFingerprint: fingerprint,
    encryptionKeyVersion: 1,
    createdAt,
    expiresAt
  });

  console.info(JSON.stringify({
    event: 'security_ip_log_recorded',
    eventId: String(entry._id),
    userId: String(userId),
    eventType,
    ipFingerprint: fingerprint,
    expiresAt: expiresAt.toISOString()
  }));

  return true;
}

module.exports = { recordSecurityIp, encryptIp, decryptIp };
