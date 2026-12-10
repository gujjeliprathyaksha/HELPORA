const nodemailer = require('nodemailer');
const AdminNotificationPreference = require('../models/AdminNotificationPreference');
const Notification = require('../models/Notification');
const User = require('../models/User');

function isMailConfigured() {
  const port = Number(process.env.SMTP_PORT);
  return Boolean(
    process.env.SMTP_HOST
    && Number.isInteger(port)
    && port > 0
    && port <= 65535
    && process.env.SMTP_USER
    && process.env.SMTP_PASSWORD
    && process.env.MAIL_FROM
    && process.env.CLIENT_URL,
  );
}

async function deliverEmail(user, notification) {
  if (!isMailConfigured()) return;
  const port = Number(process.env.SMTP_PORT);
  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure: port === 465,
    requireTLS: port !== 465,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD },
  });
  try {
    await transporter.sendMail({
      from: process.env.MAIL_FROM,
      to: user.email,
      subject: notification.title,
      text: `${notification.message}${notification.link ? `\n\n${process.env.CLIENT_URL.replace(/\/+$/, '')}${notification.link}` : ''}`,
    });
  } catch (error) {
    console.error('Admin notification email delivery failed:', error.message);
  }
}

async function notifyAdmins({
  type,
  title,
  message,
  link = '/admin/control/notifications',
  severity = 'info',
  preference = null,
  excludeUserId = null,
}) {
  const admins = await User.find({
    role: 'admin',
    isActive: true,
    accountStatus: { $nin: ['inactive', 'suspended'] },
  }).select('_id email name').lean();
  if (!admins.length) return [];
  const preferences = await AdminNotificationPreference.find({
    userId: { $in: admins.map((admin) => admin._id) },
  }).lean();
  const preferenceByUser = new Map(preferences.map((item) => [String(item.userId), item]));
  const recipients = admins.filter((admin) => {
    if (excludeUserId && String(admin._id) === String(excludeUserId)) return false;
    if (!preference) return true;
    const setting = preferenceByUser.get(String(admin._id));
    const frequency = setting?.loginFrequency || 'suspicious';
    return preference === 'suspicious' ? frequency !== 'off' : frequency === 'all';
  });
  if (!recipients.length) return [];
  const created = await Notification.insertMany(recipients.map((admin) => ({
    userId: admin._id,
    recipientRole: 'admin',
    type,
    title,
    message,
    link,
    severity,
  })));
  const emailRecipients = recipients.filter((admin) => preferenceByUser.get(String(admin._id))?.emailEnabled);
  for (const admin of emailRecipients) {
    deliverEmail(admin, { title, message, link }).catch((error) => {
      console.error('Admin notification email delivery failed:', error.message);
    });
  }
  return created;
}

async function notifyAdminsSafely(options) {
  try {
    return await notifyAdmins(options);
  } catch (error) {
    console.error(`Admin notification creation failed (${options.type}):`, error.message);
    return [];
  }
}

module.exports = { isMailConfigured, notifyAdmins, notifyAdminsSafely };
