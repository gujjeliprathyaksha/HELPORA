const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { ensureTrackedSession } = require('../services/authSessionService');

async function authenticate(req, res, next) {
  const token = req.get('authorization')?.replace(/^Bearer\s+/i, '');
  if (!token) return res.status(401).json({ message: 'Authentication required' });
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(payload.sub).select('_id name email role isActive accountStatus isPlatformOwner workspaceId authVersion +permissions');
    if (!user || !user.isActive || user.accountStatus === 'suspended' || user.accountStatus === 'inactive') {
      return res.status(401).json({ message: 'Account is unavailable' });
    }
    if ((payload.ver || 0) !== user.authVersion) return res.status(401).json({ message: 'Session is no longer valid. Please sign in again.' });
    if (user.role === 'owner') {
      user.role = 'admin';
      user.isPlatformOwner = true;
    }
    const session = await ensureTrackedSession(token, payload, user, req);
    if (!session) return res.status(401).json({ message: 'Session has expired or been revoked. Please sign in again.' });
    req.user = user;
    req.authSession = session;
    return next();
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      try {
        const expiredPayload = jwt.verify(token, process.env.JWT_SECRET, { ignoreExpiration: true });
        const expiredUser = await User.findById(expiredPayload.sub).select('_id name isActive accountStatus workspaceId authVersion');
        if (expiredUser && (expiredPayload.ver || 0) === expiredUser.authVersion) {
          await ensureTrackedSession(token, expiredPayload, expiredUser, req);
        }
      } catch (trackingError) {
        return next(trackingError);
      }
      return res.status(401).json({ message: 'Session is invalid or expired' });
    }
    if (error.name === 'JsonWebTokenError') {
      return res.status(401).json({ message: 'Session is invalid or expired' });
    }
    return next(error);
  }
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ message: 'You do not have permission to access this resource' });
    }
    return next();
  };
}

function requirePermission(...permissions) {
  return (req, res, next) => {
    if (req.user?.isPlatformOwner) return next();
    if (req.user?.role !== 'admin') {
      return res.status(403).json({ message: 'You do not have permission to access this resource' });
    }
    // Admin accounts created before permission assignment retain existing access until an owner configures them.
    if (req.user.permissions === undefined || permissions.some((permission) => req.user.permissions.includes(permission))) {
      return next();
    }
    return res.status(403).json({ message: 'You do not have permission to access this resource' });
  };
}

function requirePlatformOwner(req, res, next) {
  if (!req.user?.isPlatformOwner) {
    return res.status(403).json({ message: 'You do not have permission to access this resource' });
  }
  return next();
}

module.exports = { authenticate, requirePermission, requirePlatformOwner, requireRole };
