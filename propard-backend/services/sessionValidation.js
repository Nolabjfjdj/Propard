function hasActiveSession(sessions, jti, now = new Date()) {
  if (typeof jti !== 'string' || !jti.trim() || !Array.isArray(sessions)) {
    return false;
  }

  const nowMs = now instanceof Date ? now.getTime() : Number(now);
  if (!Number.isFinite(nowMs)) return false;

  return sessions.some(session => {
    if (!session || session.jti !== jti) return false;
    const expiresAt = new Date(session.expiresAt).getTime();
    return Number.isFinite(expiresAt) && expiresAt > nowMs;
  });
}

module.exports = { hasActiveSession };
