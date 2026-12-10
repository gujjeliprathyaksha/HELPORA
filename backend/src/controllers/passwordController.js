const crypto = require('crypto');
const nodemailer = require('nodemailer');
const PasswordResetToken = require('../models/PasswordResetToken');
const User = require('../models/User');
const { recordAuthEvent } = require('../services/authTelemetryService');
const { revokeUserSessions } = require('../services/authSessionService');

function emailConfiguration() {
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASSWORD, MAIL_FROM, CLIENT_URL } = process.env;
  if (!SMTP_HOST || !SMTP_PORT || !SMTP_USER || !SMTP_PASSWORD || !MAIL_FROM || !CLIENT_URL) return null;
  const port = Number(SMTP_PORT);
  if (!Number.isInteger(port) || port < 1 || port > 65535) return null;
  return {
    transport: nodemailer.createTransport({
      host: SMTP_HOST,
      port,
      secure: port === 465,
      requireTLS: port !== 465,
      auth: { user: SMTP_USER, pass: SMTP_PASSWORD },
    }),
    from: MAIL_FROM,
    clientUrl: CLIENT_URL.replace(/\/+$/, ''),
  };
}

async function requestReset(req, res) {
  const mail = emailConfiguration();
  if (!mail) {
    return res.status(503).json({ message: 'Password recovery is unavailable until SMTP settings are configured.' });
  }
  const genericResponse = {
    message: 'If an account exists for that email, a password reset link will be sent.',
  };
  const user = await User.findOne({ email: req.body.email.toLowerCase(), isActive: true });
  if (!user) return res.status(202).json(genericResponse);
  await recordAuthEvent({ req, user, eventType: 'password_reset_requested', succeeded: true });

  const rawToken = crypto.randomBytes(32).toString('base64url');
  const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
  await PasswordResetToken.updateMany(
    { userId: user.id, usedAt: null },
    { $set: { usedAt: new Date() } },
  );
  await PasswordResetToken.create({
    userId: user.id,
    tokenHash,
    expiresAt: new Date(Date.now() + 20 * 60 * 1000),
  });
  const resetUrl = `${mail.clientUrl}/reset-password?token=${encodeURIComponent(rawToken)}`;
  try {
    await mail.transport.sendMail({
      from: mail.from,
      to: user.email,
      subject: 'Reset your Helpora password',
      text: `Use this link within 20 minutes to reset your Helpora password: ${resetUrl}`,
      html: `<p>Use this link within 20 minutes to reset your Helpora password:</p><p><a href="${resetUrl}">Reset password</a></p>`,
    });
  } catch (error) {
    await PasswordResetToken.deleteOne({ tokenHash });
    console.error('Helpora password reset email delivery failed', { code: error.code, message: error.message });
  }
  return res.status(202).json(genericResponse);
}

async function resetPassword(req, res) {
  const tokenHash = crypto.createHash('sha256').update(req.body.token).digest('hex');
  const now = new Date();
  const resetToken = await PasswordResetToken.findOneAndUpdate({
    tokenHash,
    usedAt: null,
    expiresAt: { $gt: now },
  }, { $set: { usedAt: now } }, { new: true });
  if (!resetToken) return res.status(400).json({ message: 'This password reset link is invalid or expired.' });
  const user = await User.findOne({ _id: resetToken.userId, isActive: true }).select('+password authVersion');
  if (!user) return res.status(400).json({ message: 'This password reset link is invalid or expired.' });
  user.password = req.body.password;
  user.authVersion += 1;
  await user.save();
  await revokeUserSessions(user);
  await recordAuthEvent({ req, user, eventType: 'password_reset', succeeded: true });
  await PasswordResetToken.updateMany(
    { userId: user.id, usedAt: null },
    { $set: { usedAt: now } },
  );
  return res.json({ message: 'Password updated. Please log in with your new password.' });
}

module.exports = { requestReset, resetPassword };
