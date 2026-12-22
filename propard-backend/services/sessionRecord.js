const User = require('../models/User');
const { recordSecurityIp } = require('./securityIpLog');

async function recordIssuedSession(userId, token, req, eventType) {
  const jwt = require('jsonwebtoken');
  const decoded = jwt.decode(token);
  if (!decoded?.jti || !decoded?.exp) return { hadExistingSession: false };

  const now = new Date();
  const expiresAt = new Date(decoded.exp * 1000);
  const userAgent = String(req.get('user-agent') || '').slice(0, 300) || null;
  const before = await User.findById(userId).select('+activeSessions').lean();
  if (!before) throw new Error('Utilisateur introuvable lors de la création de session.');

  const hadExistingSession = (before.activeSessions || []).some(session => session.expiresAt > now);
  const newSession = { jti: decoded.jti, createdAt: now, expiresAt, userAgent };
  const securityEvent = { eventType, createdAt: now, userAgent };

  await User.updateOne(
    { _id: userId },
    [
      {
        $set: {
          activeSessions: {
            $filter: {
              input: { $ifNull: ['$activeSessions', []] },
              as: 'session',
              cond: { $gt: ['$$session.expiresAt', now] }
            }
          },
          revokedSessions: {
            $filter: {
              input: { $ifNull: ['$revokedSessions', []] },
              as: 'session',
              cond: { $gt: ['$$session.expiresAt', now] }
            }
          },
          securityEvents: {
            $slice: [
              { $concatArrays: [{ $ifNull: ['$securityEvents', []] }, [securityEvent]] },
              -50
            ]
          }
        }
      },
      {
        $set: {
          revokedSessions: {
            $concatArrays: [
              '$revokedSessions',
              {
                $cond: [
                  { $gt: [{ $size: '$activeSessions' }, 9] },
                  { $slice: ['$activeSessions', 0, { $subtract: [{ $size: '$activeSessions' }, 9] }] },
                  []
                ]
              }
            ]
          },
          activeSessions: {
            $slice: [{ $concatArrays: ['$activeSessions', [newSession]] }, -10]
          }
        }
      }
    ],
    { updatePipeline: true }
  );

  try {
    await recordSecurityIp(userId, req, eventType);
  } catch (error) {
    console.error('Security IP logging failed:', error.message);
  }

  const after = await User.findById(userId).select('+activeSessions').lean();
  const remaining = new Set((after?.activeSessions || []).map(session => session.jti));
  const disconnect = req.app.get('disconnectUserSessionSockets');
  if (typeof disconnect === 'function') {
    for (const session of before.activeSessions || []) {
      if (session.expiresAt > now && !remaining.has(session.jti)) {
        disconnect(userId, session.jti);
      }
    }
  }

  return { hadExistingSession };
}

module.exports = { recordIssuedSession };
