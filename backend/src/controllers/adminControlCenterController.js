const mongoose = require('mongoose');
const Joi = require('joi');
const User = require('../models/User');
const StudentProfile = require('../models/StudentProfile');
const PortfolioItem = require('../models/PortfolioItem');
const AuthEvent = require('../models/AuthEvent');
const AuthSession = require('../models/AuthSession');
const Notification = require('../models/Notification');
const AuditLog = require('../models/AuditLog');
const AdminNotificationPreference = require('../models/AdminNotificationPreference');
const { revokeUserSessions } = require('../services/authSessionService');
const { notifyAdminsSafely, isMailConfigured } = require('../services/adminNotificationService');

const preferenceSchema = Joi.object({
  loginFrequency: Joi.string().valid('off', 'suspicious', 'all').required(),
  emailEnabled: Joi.boolean().required(),
});

function pageOptions(query) {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, Number.parseInt(query.limit, 10) || 20));
  return { page, limit, skip: (page - 1) * limit };
}

function dateRange(query) {
  const now = new Date();
  const period = String(query.period || '30d');
  if (period === 'custom') {
    const from = new Date(query.from);
    const to = new Date(query.to);
    if (!query.from || !query.to || Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || from > to) {
      return { error: 'A valid custom date range is required' };
    }
    if (to.getTime() - from.getTime() > 366 * 24 * 60 * 60 * 1000) {
      return { error: 'Custom date ranges cannot exceed 366 days' };
    }
    to.setUTCHours(23, 59, 59, 999);
    return { from, to, period };
  }
  const ranges = { today: 1, '7d': 7, '30d': 30, '90d': 90 };
  if (!ranges[period]) return { error: 'Unsupported date range' };
  const from = new Date(now);
  if (period === 'today') from.setUTCHours(0, 0, 0, 0);
  else from.setUTCDate(from.getUTCDate() - ranges[period]);
  return { from, to: now, period };
}

function safeRegex(value) {
  return new RegExp(String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').slice(0, 100), 'i');
}

function validObjectId(value) {
  return mongoose.isValidObjectId(value);
}

function sendDateError(res, range) {
  if (!range.error) return false;
  res.status(400).json({ message: range.error });
  return true;
}

function safeAuditDetails(details = {}) {
  if (!details || typeof details !== 'object' || Array.isArray(details)) return {};
  const allowed = ['fields', 'permissions', 'workspaceId', 'role', 'status', 'points', 'sessionId', 'submissionId', 'verificationId'];
  return Object.fromEntries(allowed
    .filter((key) => Object.prototype.hasOwnProperty.call(details, key))
    .map((key) => {
      const value = details[key];
      if (Array.isArray(value)) return [key, value.slice(0, 30).map((item) => String(item).slice(0, 80))];
      if (typeof value === 'string') return [key, value.slice(0, 120)];
      if (typeof value === 'number' || typeof value === 'boolean') return [key, value];
      return [key, String(value).slice(0, 120)];
    }));
}

async function overview(req, res) {
  const range = dateRange(req.query);
  if (sendDateError(res, range)) return;
  const now = new Date();
  const activeUserRows = await AuthSession.aggregate([
    { $match: { revokedAt: null, expiresAt: { $gt: now } } },
    { $lookup: { from: User.collection.name, localField: 'userId', foreignField: '_id', as: 'user' } },
    { $unwind: '$user' },
    { $match: { 'user.isActive': true, 'user.accountStatus': { $nin: ['inactive', 'suspended'] } } },
    { $group: { _id: '$userId' } },
    { $count: 'count' },
  ]);
  const [
    totalRegisteredUsers,
    currentlyActiveUsers,
    successfulLoginEvents,
    newRegistrations,
    failedLoginAttempts,
    pendingPortfolioApprovals,
    suspendedAccounts,
  ] = await Promise.all([
    User.countDocuments({}),
    Promise.resolve(activeUserRows[0]?.count || 0),
    AuthEvent.countDocuments({ eventType: 'login_success', createdAt: { $gte: range.from, $lte: range.to } }),
    User.countDocuments({ createdAt: { $gte: range.from, $lte: range.to } }),
    AuthEvent.countDocuments({ eventType: 'login_failure', createdAt: { $gte: range.from, $lte: range.to } }),
    StudentProfile.countDocuments({ approvalStatus: 'pending' }),
    User.countDocuments({ accountStatus: 'suspended' }),
  ]);
  return res.json({
    period: range.period,
    stats: {
      totalRegisteredUsers,
      currentlyActiveUsers,
      successfulLoginEvents,
      newRegistrations,
      failedLoginAttempts,
      pendingPortfolioApprovals,
      suspendedAccounts,
    },
  });
}

async function listUsers(req, res) {
  const { page, limit, skip } = pageOptions(req.query);
  const status = String(req.query.status || 'all');
  const role = String(req.query.role || 'all');
  const sortBy = String(req.query.sortBy || 'createdAt');
  const sortOrder = String(req.query.sortOrder || 'desc');
  if (!['all', 'active', 'inactive', 'suspended'].includes(status)) {
    return res.status(400).json({ message: 'Unsupported account status filter' });
  }
  if (!['all', 'student', 'admin'].includes(role)) return res.status(400).json({ message: 'Unsupported role filter' });
  if (!['name', 'email', 'createdAt'].includes(sortBy)) return res.status(400).json({ message: 'Unsupported sort field' });
  if (!['asc', 'desc'].includes(sortOrder)) return res.status(400).json({ message: 'Unsupported sort direction' });
  const filter = { role: { $in: ['student', 'admin'] } };
  if (role !== 'all') filter.role = role;
  if (status === 'active') filter.isActive = true, filter.accountStatus = { $nin: ['inactive', 'suspended'] };
  if (status === 'inactive') filter.isActive = false, filter.accountStatus = { $ne: 'suspended' };
  if (status === 'suspended') filter.accountStatus = 'suspended';
  const search = String(req.query.q || '').trim().slice(0, 100);
  if (search) {
    const regex = safeRegex(search);
    const clauses = [{ name: regex }, { email: regex }];
    if (mongoose.isValidObjectId(search)) clauses.push({ _id: search });
    filter.$or = clauses;
  }
  const [users, total] = await Promise.all([
    User.find(filter).select('name email role isActive accountStatus isPlatformOwner createdAt').sort({ [sortBy]: sortOrder === 'asc' ? 1 : -1 }).skip(skip).limit(limit).lean(),
    User.countDocuments(filter),
  ]);
  const ids = users.map((user) => user._id);
  const [loginStats, profiles] = await Promise.all([
    ids.length ? AuthEvent.aggregate([
      { $match: { userId: { $in: ids }, eventType: 'login_success' } },
      { $group: { _id: '$userId', totalLogins: { $sum: 1 }, lastLogin: { $max: '$createdAt' } } },
    ]) : [],
    ids.length ? StudentProfile.find({ userId: { $in: ids } }).select('userId approvalStatus isPublished').lean() : [],
  ]);
  const loginByUser = new Map(loginStats.map((item) => [String(item._id), item]));
  const profileByUser = new Map(profiles.map((profile) => [String(profile.userId), profile]));
  return res.json({
    users: users.map((user) => ({
      ...user,
      accountStatus: user.accountStatus || (user.isActive ? 'active' : 'inactive'),
      totalLogins: loginByUser.get(String(user._id))?.totalLogins || 0,
      lastLogin: loginByUser.get(String(user._id))?.lastLogin || null,
      portfolioStatus: profileByUser.get(String(user._id))?.approvalStatus || null,
      portfolioPublic: Boolean(profileByUser.get(String(user._id))?.isPublished),
    })),
    page,
    limit,
    total,
    pages: Math.ceil(total / limit),
    filters: { status, role, sortBy, sortOrder },
  });
}

async function getUser(req, res) {
  if (!validObjectId(req.params.id)) return res.status(400).json({ message: 'A valid user ID is required' });
  const user = await User.findById(req.params.id).select('name email role isActive accountStatus isPlatformOwner createdAt').lean();
  if (!user) return res.status(404).json({ message: 'User not found' });
  const [loginStats, events, sessions] = await Promise.all([
    AuthEvent.aggregate([
      { $match: { userId: user._id, eventType: 'login_success' } },
      { $group: { _id: null, totalLogins: { $sum: 1 }, lastLogin: { $max: '$createdAt' } } },
    ]),
    AuthEvent.find({ userId: user._id }).select('eventType succeeded createdAt browser platform device failureCode').sort({ createdAt: -1 }).limit(10).lean(),
    user.isActive && user.accountStatus !== 'inactive' && user.accountStatus !== 'suspended'
      ? AuthSession.countDocuments({ userId: user._id, revokedAt: null, expiresAt: { $gt: new Date() } })
      : Promise.resolve(0),
  ]);
  let profile = null;
  let items = [];
  if (user.role === 'student') {
    [profile, items] = await Promise.all([
      StudentProfile.findOne({ userId: user._id }).select('headline about approvalStatus isPublished slug publicId createdAt updatedAt').lean(),
      PortfolioItem.find({ userId: user._id }).select('type isPublic createdAt updatedAt').sort({ createdAt: -1 }).limit(50).lean(),
    ]);
  }
  return res.json({
    user: { ...user, accountStatus: user.accountStatus || (user.isActive ? 'active' : 'inactive') },
    profile,
    portfolioItems: items,
    totalLogins: loginStats[0]?.totalLogins || 0,
    lastLogin: loginStats[0]?.lastLogin || null,
    activeSessions: sessions,
    recentEvents: events,
  });
}

async function setUserStatus(req, res) {
  if (!validObjectId(req.params.id)) return res.status(400).json({ message: 'A valid user ID is required' });
  const { error, value } = Joi.object({
    status: Joi.string().valid('active', 'inactive', 'suspended').required(),
  }).validate(req.body, { abortEarly: false, stripUnknown: true });
  if (error) return res.status(400).json({ message: error.details.map((item) => item.message).join('; ') });
  if (String(req.params.id) === String(req.user.id)) return res.status(400).json({ message: 'You cannot change your own account status' });
  const user = await User.findOneAndUpdate(
    { _id: req.params.id, role: { $in: ['student', 'admin'] }, isPlatformOwner: { $ne: true } },
    {
      $set: { isActive: value.status === 'active', accountStatus: value.status },
      $inc: { authVersion: 1 },
    },
    { new: true, runValidators: true },
  ).select('name email role isActive accountStatus');
  if (!user) return res.status(404).json({ message: 'User not found' });
  if (value.status !== 'active') {
    await revokeUserSessions(user, req.user.id);
  }
  await AuditLog.create({
    actorId: req.user.id,
    action: value.status === 'suspended' ? 'user_account_suspended' : `user_account_${value.status}`,
    targetId: user.id,
    details: { role: user.role },
  });
  await notifyAdminsSafely({
    type: 'account_status_changed',
    title: value.status === 'suspended' ? 'Account suspended' : 'Account status changed',
    message: `${user.name}'s account was ${value.status}.`,
    severity: value.status === 'suspended' ? 'warning' : 'info',
    excludeUserId: req.user.id,
  });
  return res.json({ user });
}

async function listLoginActivity(req, res) {
  const range = dateRange(req.query);
  if (sendDateError(res, range)) return;
  const { page, limit, skip } = pageOptions(req.query);
  const eventType = String(req.query.eventType || 'all');
  const allowedTypes = ['login_success', 'login_failure', 'logout', 'session_expired', 'password_reset_requested', 'password_reset', 'account_created', 'session_revoked'];
  if (eventType !== 'all' && !allowedTypes.includes(eventType)) return res.status(400).json({ message: 'Unsupported event type' });
  const filter = { createdAt: { $gte: range.from, $lte: range.to } };
  if (eventType !== 'all') filter.eventType = eventType;
  const search = String(req.query.q || '').trim().slice(0, 100);
  if (search) {
    filter.$or = [{ displayName: safeRegex(search) }, { identifierLabel: safeRegex(search) }];
    if (validObjectId(search)) filter.$or.push({ userId: search });
  }
  const [events, total] = await Promise.all([
    AuthEvent.find(filter).select('userId displayName identifierLabel eventType succeeded createdAt browser platform device failureCode').sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    AuthEvent.countDocuments(filter),
  ]);
  return res.json({ events, page, limit, total, pages: Math.ceil(total / limit), period: range.period });
}

async function listSessions(req, res) {
  const { page, limit, skip } = pageOptions(req.query);
  const now = new Date();
  const filter = { revokedAt: null, expiresAt: { $gt: now } };
  const search = String(req.query.q || '').trim().slice(0, 100);
  const stages = [
    { $match: filter },
    { $lookup: { from: User.collection.name, localField: 'userId', foreignField: '_id', as: 'user' } },
    { $unwind: '$user' },
    { $match: { 'user.isActive': true, 'user.accountStatus': { $nin: ['inactive', 'suspended'] } } },
  ];
  if (search) {
    const regex = safeRegex(search);
    const clauses = [{ 'user.name': regex }, { 'user.email': regex }];
    if (validObjectId(search)) clauses.push({ 'user._id': new mongoose.Types.ObjectId(search) });
    stages.push({ $match: { $or: clauses } });
  }
  stages.push({
    $facet: {
      sessions: [
        { $sort: { lastActivityAt: -1 } },
        { $skip: skip },
        { $limit: limit },
        {
          $project: {
            browser: 1,
            platform: 1,
            device: 1,
            lastActivityAt: 1,
            expiresAt: 1,
            createdAt: 1,
            user: { _id: '$user._id', name: '$user.name', email: '$user.email', role: '$user.role' },
          },
        },
      ],
      metadata: [{ $count: 'total' }],
    },
  });
  const [result] = await AuthSession.aggregate(stages);
  const sessions = result?.sessions || [];
  const total = result?.metadata[0]?.total || 0;
  return res.json({
    sessions: sessions.map((session) => ({
      id: session._id,
      user: session.user ? { id: session.user._id, name: session.user.name, email: session.user.email, role: session.user.role } : null,
      browser: session.browser,
      platform: session.platform,
      device: session.device,
      lastActivityAt: session.lastActivityAt,
      expiresAt: session.expiresAt,
      createdAt: session.createdAt,
    })),
    page,
    limit,
    total,
    pages: Math.ceil(total / limit),
  });
}

async function revokeSession(req, res) {
  if (!validObjectId(req.params.id)) return res.status(400).json({ message: 'A valid session ID is required' });
  const session = await AuthSession.findOneAndUpdate(
    { _id: req.params.id, revokedAt: null, expiresAt: { $gt: new Date() } },
    { $set: { revokedAt: new Date(), revokedBy: req.user.id } },
    { new: true },
  ).select('+sessionHash +ipHash').populate('userId', 'name workspaceId');
  if (!session) return res.status(404).json({ message: 'Active session not found' });
  await Promise.all([
    AuthEvent.create({
      userId: session.userId?._id || null,
      workspaceId: session.userId?.workspaceId || null,
      eventType: 'session_revoked',
      succeeded: true,
      sessionHash: session.sessionHash,
      displayName: session.userId?.name || '',
      browser: session.browser,
      platform: session.platform,
      device: session.device,
      ipHash: session.ipHash,
    }),
    AuditLog.create({
      actorId: req.user.id,
      action: 'user_session_revoked',
      targetId: session.userId?._id || null,
      details: { sessionId: String(session._id) },
    }),
  ]);
  return res.json({ revoked: true });
}

async function securitySummary(req, res) {
  const range = dateRange(req.query);
  if (sendDateError(res, range)) return;
  const filter = { createdAt: { $gte: range.from, $lte: range.to } };
  const now = new Date();
  const activeSessionRows = AuthSession.aggregate([
    { $match: { revokedAt: null, expiresAt: { $gt: now } } },
    { $lookup: { from: User.collection.name, localField: 'userId', foreignField: '_id', as: 'user' } },
    { $unwind: '$user' },
    { $match: { 'user.isActive': true, 'user.accountStatus': { $nin: ['inactive', 'suspended'] } } },
    { $count: 'count' },
  ]);
  const [failedAttempts, recentFailures, activeSessions, recentEvents, recentAudit] = await Promise.all([
    AuthEvent.countDocuments({ ...filter, eventType: 'login_failure' }),
    AuthEvent.find({ ...filter, eventType: 'login_failure' }).select('displayName identifierLabel createdAt browser platform device failureCode').sort({ createdAt: -1 }).limit(50).lean(),
    activeSessionRows.then((rows) => rows[0]?.count || 0),
    AuthEvent.find({ ...filter, eventType: { $in: ['login_failure', 'password_reset_requested', 'session_revoked', 'session_expired'] } }).select('displayName identifierLabel eventType succeeded createdAt browser platform device failureCode').sort({ createdAt: -1 }).limit(20).lean(),
    AuditLog.find({ createdAt: { $gte: range.from, $lte: range.to } }).select('actorId action targetId createdAt').populate('actorId', 'name').sort({ createdAt: -1 }).limit(20).lean(),
  ]);
  const repeatedFailures = await AuthEvent.aggregate([
    { $match: { ...filter, eventType: 'login_failure', identifierHash: { $ne: '' } } },
    { $group: { _id: '$identifierHash', attempts: { $sum: 1 }, latest: { $max: '$createdAt' } } },
    { $match: { attempts: { $gte: 5 } } },
    { $count: 'count' },
  ]);
  return res.json({
    period: range.period,
    failedAttempts,
    repeatedFailedIdentifiers: repeatedFailures[0]?.count || 0,
    activeSessions,
    recentFailures,
    recentEvents,
    recentAdminActions: recentAudit.map((entry) => ({
      actor: entry.actorId?.name || 'Former account',
      action: entry.action,
      targetId: entry.targetId,
      createdAt: entry.createdAt,
    })),
  });
}

async function analytics(req, res) {
  const range = dateRange(req.query);
  if (sendDateError(res, range)) return;
  const unit = String(req.query.unit || 'daily');
  if (!['daily', 'weekly', 'monthly'].includes(unit)) return res.status(400).json({ message: 'Unsupported analytics interval' });
  const truncUnit = { daily: 'day', weekly: 'week', monthly: 'month' }[unit];
  const bucket = {
    $dateToString: {
      format: unit === 'monthly' ? '%Y-%m' : '%Y-%m-%d',
      date: { $dateTrunc: { date: '$createdAt', unit: truncUnit, startOfWeek: 'Monday', timezone: 'UTC' } },
      timezone: 'UTC',
    },
  };
  const [loginRows, registrationRows, activeUsers, inactiveUsers] = await Promise.all([
    AuthEvent.aggregate([
      { $match: { createdAt: { $gte: range.from, $lte: range.to }, eventType: { $in: ['login_success', 'login_failure'] } } },
      { $group: { _id: { period: bucket, eventType: '$eventType' }, count: { $sum: 1 } } },
      { $sort: { '_id.period': 1 } },
    ]),
    User.aggregate([
      { $match: { createdAt: { $gte: range.from, $lte: range.to } } },
      { $group: { _id: bucket, registrations: { $sum: 1 } } },
      { $sort: { _id: 1 } },
    ]),
    User.countDocuments({ isActive: true, accountStatus: { $nin: ['suspended', 'inactive'] } }),
    User.countDocuments({ $or: [{ isActive: false }, { accountStatus: { $in: ['suspended', 'inactive'] } }] }),
  ]);
  const loginTrend = new Map();
  for (const row of loginRows) {
    const current = loginTrend.get(row._id.period) || { period: row._id.period, successfulLogins: 0, failedLogins: 0 };
    if (row._id.eventType === 'login_success') current.successfulLogins = row.count;
    else current.failedLogins = row.count;
    loginTrend.set(row._id.period, current);
  }
  return res.json({
    unit,
    period: range.period,
    loginTrend: [...loginTrend.values()],
    registrationTrend: registrationRows.map((row) => ({ period: row._id, registrations: row.registrations })),
    accountStatus: { active: activeUsers, inactive: inactiveUsers },
  });
}

async function listNotifications(req, res) {
  const { page, limit, skip } = pageOptions(req.query);
  const recipientFilter = {
    recipientRole: 'admin',
    $or: [{ userId: req.user.id }, { userId: null }],
  };
  const filter = { ...recipientFilter };
  const unread = String(req.query.unread || 'all');
  if (!['all', 'true', 'false'].includes(unread)) {
    return res.status(400).json({ message: 'Unsupported notification read-status filter' });
  }
  if (unread === 'true') filter.readAt = null;
  if (unread === 'false') filter.readAt = { $ne: null };
  const severity = String(req.query.severity || 'all');
  if (!['all', 'info', 'warning', 'critical'].includes(severity)) {
    return res.status(400).json({ message: 'Unsupported notification severity filter' });
  }
  if (severity !== 'all') filter.severity = severity;
  const search = String(req.query.q || '').trim().slice(0, 100);
  if (search) filter.$and = [{ $or: [{ title: safeRegex(search) }, { message: safeRegex(search) }] }];
  const [notifications, total, unreadCount] = await Promise.all([
    Notification.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    Notification.countDocuments(filter),
    Notification.countDocuments({ ...recipientFilter, readAt: null }),
  ]);
  return res.json({ notifications, unreadCount, page, limit, total, pages: Math.ceil(total / limit) });
}

async function getNotificationPreferences(req, res) {
  const preference = await AdminNotificationPreference.findOne({ userId: req.user.id }).lean();
  return res.json({
    preferences: preference || { loginFrequency: 'suspicious', emailEnabled: false },
    emailConfigured: isMailConfigured(),
  });
}

async function updateNotificationPreferences(req, res) {
  const { error, value } = preferenceSchema.validate(req.body, { abortEarly: false, stripUnknown: true });
  if (error) return res.status(400).json({ message: error.details.map((item) => item.message).join('; ') });
  if (value.emailEnabled && !isMailConfigured()) {
    return res.status(400).json({ message: 'Email notifications require the configured SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASSWORD, MAIL_FROM, and CLIENT_URL settings.' });
  }
  const preferences = await AdminNotificationPreference.findOneAndUpdate(
    { userId: req.user.id },
    { $set: value, $setOnInsert: { userId: req.user.id } },
    { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true },
  );
  await AuditLog.create({
    actorId: req.user.id,
    action: 'admin_notification_preferences_updated',
    targetId: preferences.id,
    details: value,
  });
  return res.json({ preferences, emailConfigured: isMailConfigured() });
}

async function auditLogs(req, res) {
  const range = dateRange(req.query);
  if (sendDateError(res, range)) return;
  const { page, limit, skip } = pageOptions(req.query);
  const filter = { createdAt: { $gte: range.from, $lte: range.to } };
  const search = String(req.query.q || '').trim().slice(0, 100);
  if (search) filter.action = safeRegex(search);
  const [logs, total] = await Promise.all([
    AuditLog.find(filter).select('actorId action targetId details createdAt').populate('actorId', 'name').sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    AuditLog.countDocuments(filter),
  ]);
  return res.json({
    logs: logs.map((log) => ({
      id: log._id,
      actor: log.actorId?.name || 'Former account',
      action: log.action,
      targetId: log.targetId,
      details: safeAuditDetails(log.details),
      createdAt: log.createdAt,
    })),
    page,
    limit,
    total,
    pages: Math.ceil(total / limit),
    period: range.period,
  });
}

async function notificationStream(req, res) {
  const headerCursor = req.get('last-event-id');
  let cursor = mongoose.isValidObjectId(headerCursor) ? new mongoose.Types.ObjectId(headerCursor) : null;
  res.status(200);
  res.set({
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  res.flushHeaders();
  res.write('retry: 5000\n\n');
  const filter = {
    recipientRole: 'admin',
    $or: [{ userId: req.user.id }, { userId: null }],
  };
  let busy = false;
  const sendUpdates = async () => {
    if (busy || res.writableEnded) return;
    busy = true;
    try {
      const updates = await Notification.find({
        ...filter,
        ...(cursor ? { _id: { $gt: cursor } } : { createdAt: { $gt: new Date(Date.now() - 15000) } }),
      }).sort({ _id: 1 }).limit(100).lean();
      for (const update of updates) {
        cursor = update._id;
        res.write(`id: ${update._id}\nevent: notification\ndata: ${JSON.stringify(update)}\n\n`);
      }
      if (!updates.length) res.write(': heartbeat\n\n');
    } catch (error) {
      console.error('Admin notification stream query failed:', error.message);
      if (!res.writableEnded) res.write(': notification stream temporarily unavailable\n\n');
    } finally {
      busy = false;
    }
  };
  await sendUpdates();
  const timer = setInterval(() => { sendUpdates(); }, 10000);
  res.on('close', () => clearInterval(timer));
}

module.exports = {
  analytics,
  auditLogs,
  getNotificationPreferences,
  getUser,
  listLoginActivity,
  listNotifications,
  listSessions,
  listUsers,
  notificationStream,
  overview,
  revokeSession,
  securitySummary,
  setUserStatus,
  updateNotificationPreferences,
};
