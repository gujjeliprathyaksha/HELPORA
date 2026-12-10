const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const AuthSession = require('../models/AuthSession');
const { clientMetadata, hashValue } = require('./authTelemetryService');
const AuthEvent = require('../models/AuthEvent');

const activityRefreshMs = 60 * 1000;

async function createSessionToken(user, req) {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 24) throw new Error('JWT_SECRET must be set to a strong secret of at least 24 characters');
  const sessionId = crypto.randomUUID();
  const sessionHash = hashValue(sessionId);
  const now = new Date();
  const token = jwt.sign({ sub: user.id, ver: user.authVersion || 0, sid: sessionId }, secret, { expiresIn: '7d' });
  const expiresAt = new Date(jwt.decode(token).exp * 1000);
  const metadata = clientMetadata(req);
  await AuthSession.create({
    userId: user.id,
    workspaceId: user.workspaceId || null,
    sessionHash,
    browser: metadata.browser,
    platform: metadata.platform,
    device: metadata.device,
    ipHash: metadata.ipHash,
    lastActivityAt: now,
    expiresAt,
  });
  return {
    sessionHash,
    token,
  };
}

async function ensureTrackedSession(token, payload, user, req) {
  const sessionIdHash = payload.sid ? hashValue(payload.sid) : hashValue(token);
  const now = new Date();
  let session = await AuthSession.findOne({ sessionHash: sessionIdHash, userId: user.id });
  if (!session) {
    const expiresAt = payload.exp ? new Date(payload.exp * 1000) : now;
    const metadata = clientMetadata(req);
    try {
      session = await AuthSession.create({
        userId: user.id,
        workspaceId: user.workspaceId || null,
        sessionHash: sessionIdHash,
        browser: metadata.browser,
        platform: metadata.platform,
        device: metadata.device,
        ipHash: metadata.ipHash,
        lastActivityAt: now,
        expiresAt,
      });
    } catch (error) {
      if (error.code !== 11000) throw error;
      session = await AuthSession.findOne({ sessionHash: sessionIdHash, userId: user.id });
    }
  }
  if (!session) return null;
  if (!session.revokedAt && session.expiresAt <= now) {
    const updated = await AuthSession.updateOne(
      { _id: session._id, revokedAt: null },
      { $set: { revokedAt: now } },
    );
    if (updated.modifiedCount) {
      await AuthEvent.create({
        userId: user.id,
        workspaceId: user.workspaceId || null,
        eventType: 'session_expired',
        succeeded: true,
        displayName: user.name,
        sessionHash: sessionIdHash,
        browser: session.browser,
        platform: session.platform,
        device: session.device,
        ipHash: session.ipHash,
      });
    }
    return null;
  }
  if (session.revokedAt) return null;

  if (session.lastActivityAt.getTime() <= now.getTime() - activityRefreshMs) {
    const result = await AuthSession.updateOne(
      { _id: session._id, revokedAt: null, expiresAt: { $gt: now } },
      { $set: { lastActivityAt: now } },
    );
    if (!result.matchedCount) return null;
  }
  return { id: session._id, sessionHash: sessionIdHash, expiresAt: session.expiresAt };
}

async function revokeUserSessions(user, revokedBy) {
  const userId = user?._id || user?.id || user;
  const sessions = await AuthSession.find({ userId, revokedAt: null }).select('+sessionHash +ipHash');
  const now = new Date();
  const events = await Promise.all(sessions.map(async (session) => {
    const result = await AuthSession.updateOne(
      { _id: session._id, revokedAt: null },
      { $set: { revokedAt: now, ...(revokedBy ? { revokedBy } : {}) } },
    );
    if (!result.modifiedCount) return null;
    return {
      userId,
      workspaceId: user?.workspaceId || session.workspaceId || null,
      eventType: 'session_revoked',
      succeeded: true,
      displayName: user?.name || '',
      sessionHash: session.sessionHash,
      browser: session.browser,
      platform: session.platform,
      device: session.device,
      ipHash: session.ipHash,
    };
  }));
  const revokedEvents = events.filter(Boolean);
  if (revokedEvents.length) await AuthEvent.insertMany(revokedEvents);
  return revokedEvents.length;
}

module.exports = { createSessionToken, ensureTrackedSession, revokeUserSessions };
