const User = require('../models/User');
const { recordRegistrationNameMatches } = require('../services/duplicateDetectionService');
const OnboardingQR = require('../models/OnboardingQR');
const { createStudentWorkspace } = require('../services/workspaceProvisioningService');
const { createSessionToken } = require('../services/authSessionService');
const { recordAuthEvent } = require('../services/authTelemetryService');
const AuthSession = require('../models/AuthSession');

function publicUser(user) {
  const isPlatformOwner = Boolean(user.isPlatformOwner || user.role === 'owner');
  const result = {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role === 'owner' ? 'admin' : user.role,
    isPlatformOwner,
  };
  if (user.permissions !== undefined) result.permissions = user.permissions;
  return result;
}

async function register(req, res, next) {
  try {
    const email = req.body.email.toLowerCase();
    if (await User.exists({ email })) return res.status(409).json({ message: 'An account with this email already exists' });
    let onboardingSource = null;
    let batchTag = '';
    if (req.body.onboardingCode) {
      const qr = await OnboardingQR.findOne({
        code: req.body.onboardingCode,
        isActive: true,
        $or: [{ expiresAt: null }, { expiresAt: { $gt: new Date() } }],
      });
      if (qr) {
        onboardingSource = qr._id;
        batchTag = qr.batchTag || '';
      }
    }
    const { user, profile } = await createStudentWorkspace({
      name: req.body.name,
      email,
      password: req.body.password,
      onboardingSource,
      batchTag,
    });
    if (onboardingSource) await OnboardingQR.updateOne({ _id: onboardingSource }, { $inc: { registeredCount: 1 } });
    await recordRegistrationNameMatches(user);
    const session = await createSessionToken(user, req);
    await recordAuthEvent({ req, user, eventType: 'account_created', succeeded: true, sessionHash: session.sessionHash });
    await recordAuthEvent({ req, user, eventType: 'login_success', succeeded: true, sessionHash: session.sessionHash });
    return res.status(201).json({
      token: session.token,
      user: publicUser(user),
      profile: { slug: profile.slug },
    });
  } catch (error) {
    return next(error);
  }
}

async function login(req, res, next) {
  try {
    const user = await User.findOne({ email: req.body.email.toLowerCase() }).select('+password +permissions');
    const validCredentials = user
      && user.isActive
      && user.accountStatus !== 'suspended'
      && user.accountStatus !== 'inactive'
      && await user.comparePassword(req.body.password);
    if (!validCredentials) {
      await recordAuthEvent({
        req,
        user,
        eventType: 'login_failure',
        succeeded: false,
        identifier: req.body.email,
        failureCode: user && (!user.isActive || user.accountStatus === 'suspended' || user.accountStatus === 'inactive')
          ? 'account_inactive'
          : 'bad_credentials',
      });
      return res.status(401).json({ message: 'Email or password is incorrect' });
    }
    const session = await createSessionToken(user, req);
    try {
      await recordAuthEvent({ req, user, eventType: 'login_success', succeeded: true, sessionHash: session.sessionHash });
    } catch (error) {
      await AuthSession.updateOne({ sessionHash: session.sessionHash }, { $set: { revokedAt: new Date() } });
      throw error;
    }
    return res.json({
      token: session.token,
      user: publicUser(user),
    });
  } catch (error) {
    return next(error);
  }
}

async function logout(req, res) {
  const now = new Date();
  if (req.authSession) {
    const result = await AuthSession.updateOne(
      { _id: req.authSession.id, revokedAt: null },
      { $set: { revokedAt: now } },
    );
    if (result.modifiedCount) {
      await recordAuthEvent({
        req,
        user: req.user,
        eventType: 'logout',
        succeeded: true,
        sessionHash: req.authSession.sessionHash,
      });
    }
  }
  return res.json({ loggedOut: true });
}

async function me(req, res) {
  return res.json({ user: publicUser(req.user) });
}

module.exports = { login, logout, me, register };
