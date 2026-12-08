const jwt = require('jsonwebtoken');
const User = require('../models/User');

async function authenticate(req, res, next) {
  const token = req.get('authorization')?.replace(/^Bearer\s+/i, '');
  if (!token) return res.status(401).json({ message: 'Authentication required' });
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(payload.sub).select('_id name email role isActive authVersion +permissions');
    if (!user || !user.isActive) return res.status(401).json({ message: 'Account is unavailable' });
    if ((payload.ver || 0) !== user.authVersion) return res.status(401).json({ message: 'Session is no longer valid. Please sign in again.' });
    req.user = user;
    return next();
  } catch (error) {
    if (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError') {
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
    if (req.user?.role === 'owner') return next();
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

module.exports = { authenticate, requirePermission, requireRole };
