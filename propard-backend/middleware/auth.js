const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { effectiveStaffRole } = require('../utils/staffAllowlist');

const SESSION_ENFORCEMENT_START = Math.floor(Date.UTC(2026, 11, 3, 0, 0, 0) / 1000);

module.exports = async function(req, res, next) {
  const token = req.header('Authorization')?.replace(/^Bearer\s+/i, '');

  if (!token) {
    return res.status(401).json({ error: 'Accès refusé, token manquant' });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });

    if (!decoded?.id) {
      return res.status(401).json({ error: 'Token invalide' });
    }

    const tokenSessionVersion = Number.isInteger(decoded.sessionVersion)
      ? decoded.sessionVersion
      : 0;

    const user = await User.findById(decoded.id).select(
      '_id sessionVersion staffRole bannedAt banExpiresAt banReason +revokedSessions +activeSessions'
    );

    if (
      !user ||
      user.sessionVersion !== tokenSessionVersion ||
      (decoded.jti && (user.revokedSessions || []).some(session => session.jti === decoded.jti)) ||
      (decoded.jti && Number.isFinite(decoded.iat) && decoded.iat >= SESSION_ENFORCEMENT_START &&
        !(user.activeSessions || []).some(session => session.jti === decoded.jti && session.expiresAt > new Date()))
    ) {
      return res.status(401).json({ error: 'Session expirée' });
    }

    if (user.bannedAt && user.banExpiresAt && user.banExpiresAt <= new Date()) {
      user.bannedAt = null;
      user.banExpiresAt = null;
      user.banReason = null;
      user.sessionVersion += 1;
      await user.save();
    } else if (user.bannedAt) {
      return res.status(403).json({ error: 'Compte banni' });
    }

    req.user = {
      ...decoded,
      // Rôle en base plafonné par la liste blanche des variables d'environnement
      staffRole: effectiveStaffRole(user._id, user.staffRole)
    };
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Token invalide' });
  }
};
