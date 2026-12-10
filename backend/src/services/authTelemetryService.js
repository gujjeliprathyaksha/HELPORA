const crypto = require('crypto');
const AuthEvent = require('../models/AuthEvent');
const { notifyAdminsSafely } = require('./adminNotificationService');

function hashValue(value) {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 24) throw new Error('JWT_SECRET must be set to a strong secret of at least 24 characters');
  return crypto.createHmac('sha256', secret).update(String(value || '')).digest('hex');
}

function maskedIdentifier(value) {
  const identifier = String(value || '').trim().toLowerCase().slice(0, 254);
  if (!identifier) return '';
  const atIndex = identifier.indexOf('@');
  if (atIndex < 1) return `${identifier.slice(0, 1)}***`;
  return `${identifier.slice(0, 1)}***${identifier.slice(atIndex)}`;
}

function clientMetadata(req) {
  const userAgent = String(req.get('user-agent') || '');
  const browser = /Edg\//i.test(userAgent) ? 'Edge'
    : /Firefox\//i.test(userAgent) ? 'Firefox'
      : /Chrome\//i.test(userAgent) ? 'Chrome'
        : /Safari\//i.test(userAgent) ? 'Safari'
          : /MSIE|Trident/i.test(userAgent) ? 'Internet Explorer'
            : 'Unknown';
  const platform = /Windows/i.test(userAgent) ? 'Windows'
    : /Android/i.test(userAgent) ? 'Android'
      : /iPhone|iPad|iPod/i.test(userAgent) ? 'iOS'
        : /Mac OS/i.test(userAgent) ? 'macOS'
          : /Linux/i.test(userAgent) ? 'Linux'
            : 'Unknown';
  const device = /iPad|Tablet/i.test(userAgent) ? 'Tablet'
    : /Mobile|Android|iPhone|iPod/i.test(userAgent) ? 'Mobile'
      : 'Desktop';
  return { browser, platform, device, ipHash: hashValue(req.ip || '') };
}

async function recordAuthEvent({
  req,
  user = null,
  eventType,
  succeeded,
  identifier = '',
  sessionHash = '',
  failureCode = '',
}) {
  const metadata = clientMetadata(req);
  const event = await AuthEvent.create({
    userId: user?._id || user?.id || null,
    workspaceId: user?.workspaceId || null,
    eventType,
    succeeded,
    displayName: user?.name || '',
    identifierLabel: maskedIdentifier(identifier),
    identifierHash: identifier ? hashValue(identifier.trim().toLowerCase()) : '',
    sessionHash,
    ipHash: metadata.ipHash,
    browser: metadata.browser,
    platform: metadata.platform,
    device: metadata.device,
    failureCode,
  });
  if (eventType === 'account_created') {
    await notifyAdminsSafely({
      type: 'new_account',
      title: 'New student account created',
      message: `${user?.name || 'A student'} created an account.`,
      severity: 'info',
    });
  } else if (eventType === 'password_reset_requested') {
    await notifyAdminsSafely({
      type: 'password_reset_request',
      title: 'Password reset requested',
      message: `A password reset was requested for ${event.identifierLabel || 'an account'}.`,
      severity: 'warning',
    });
  } else if (eventType === 'login_success') {
    await notifyAdminsSafely({
      type: 'successful_login',
      title: 'Successful login',
      message: `${user?.name || 'A user'} signed in.`,
      severity: 'info',
      preference: 'all',
    });
  } else if (eventType === 'login_failure') {
    const thresholdStart = new Date(Date.now() - 15 * 60 * 1000);
    const repeatedCount = await AuthEvent.countDocuments({
      eventType: 'login_failure',
      createdAt: { $gte: thresholdStart },
      $or: [
        ...(event.identifierHash ? [{ identifierHash: event.identifierHash }] : []),
        { ipHash: metadata.ipHash },
      ],
    });
    if (repeatedCount >= 5 && repeatedCount % 5 === 0) {
      await notifyAdminsSafely({
        type: 'repeated_failed_login',
        title: 'Repeated failed login attempts',
        message: `${repeatedCount} failed attempts were recorded for ${event.identifierLabel || 'an account'} in 15 minutes.`,
        severity: 'critical',
        preference: 'suspicious',
      });
    }
  }
  return event;
}

module.exports = { clientMetadata, hashValue, recordAuthEvent };
