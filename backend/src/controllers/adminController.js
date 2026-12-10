const User = require('../models/User');
const StudentProfile = require('../models/StudentProfile');
const PortfolioItem = require('../models/PortfolioItem');
const PlatformConfig = require('../models/PlatformConfig');
const AuditLog = require('../models/AuditLog');
const StudentAcademicRecord = require('../models/StudentAcademicRecord');
const AssessmentAttempt = require('../models/AssessmentAttempt');
const CareerOpportunity = require('../models/CareerOpportunity');
const OpportunityInteraction = require('../models/OpportunityInteraction');
const Joi = require('joi');
const { adminPermissions } = require('../utils/permissions');
const { createStudentWorkspace } = require('../services/workspaceProvisioningService');
const { recordAuthEvent } = require('../services/authTelemetryService');
const { revokeUserSessions } = require('../services/authSessionService');

const adminSchema = Joi.object({
  name: Joi.string().trim().min(2).max(120).required(),
  email: Joi.string().trim().email().max(254).required(),
  password: Joi.string().min(12).max(128).required(),
  permissions: Joi.array().items(Joi.string().valid(...adminPermissions)).unique().max(adminPermissions.length).required(),
});

const studentProvisionSchema = Joi.object({
  name: Joi.string().trim().min(2).max(120).required(),
  email: Joi.string().trim().email().max(254).required(),
  password: Joi.string().min(12).max(128).required(),
});

const configSchema = Joi.object({
  categories: Joi.object({
    skills: Joi.array().items(Joi.string().trim().min(1).max(100)).max(100).unique(),
    projects: Joi.array().items(Joi.string().trim().min(1).max(100)).max(100).unique(),
    certificates: Joi.array().items(Joi.string().trim().min(1).max(100)).max(100).unique(),
    achievements: Joi.array().items(Joi.string().trim().min(1).max(100)).max(100).unique(),
    career: Joi.array().items(Joi.string().trim().min(1).max(100)).max(100).unique(),
    education: Joi.array().items(Joi.string().trim().min(1).max(100)).max(100).unique(),
  }).min(1),
  sections: Joi.array().items(Joi.string().trim().pattern(/^[a-z][a-z0-9-]*$/).max(50)).max(50).unique(),
  featureFlags: Joi.object().pattern(/^[a-z][a-z0-9-]*$/, Joi.boolean()).max(100),
  announcements: Joi.array().items(Joi.string().trim().max(500)).max(50),
}).min(1);

async function overview(_req, res) {
  const now = new Date();
  const firstMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5, 1));
  const monthKeys = Array.from({ length: 6 }, (_value, index) => {
    const date = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5 + index, 1));
    return {
      key: date.toISOString().slice(0, 7),
      label: new Intl.DateTimeFormat('en', { month: 'short', year: '2-digit', timeZone: 'UTC' }).format(date),
    };
  });
  const [
    students,
    activeStudents,
    pendingApprovals,
    published,
    projects,
    certificates,
    recentStudents,
    registrationRows,
    topSkillRows,
    assessmentRows,
    applicationRows,
    internshipListings,
  ] = await Promise.all([
    User.countDocuments({ role: 'student' }),
    User.countDocuments({ role: 'student', isActive: true }),
    StudentProfile.countDocuments({ approvalStatus: 'pending' }),
    StudentProfile.countDocuments({ isPublished: true, approvalStatus: 'approved' }),
    PortfolioItem.countDocuments({ type: 'project' }),
    PortfolioItem.countDocuments({ type: 'certification' }),
    User.find({ role: 'student' }).select('name email isActive createdAt').sort({ createdAt: -1 }).limit(8).lean(),
    User.aggregate([
      { $match: { role: 'student', createdAt: { $gte: firstMonth } } },
      { $group: { _id: { $dateToString: { format: '%Y-%m', date: '$createdAt', timezone: 'UTC' } }, registrations: { $sum: 1 } } },
    ]),
    PortfolioItem.aggregate([
      { $match: { type: 'skill' } },
      { $lookup: { from: User.collection.name, localField: 'userId', foreignField: '_id', as: 'owner' } },
      { $match: { 'owner.role': 'student' } },
      { $project: {
        userId: 1,
        skill: {
          $toLower: {
            $trim: {
              input: { $convert: { input: '$payload.name', to: 'string', onError: '', onNull: '' } },
            },
          },
        },
      } },
      { $match: { skill: { $ne: '' } } },
      { $group: { _id: '$skill', students: { $addToSet: '$userId' } } },
      { $project: { _id: 0, name: '$_id', students: { $size: '$students' } } },
      { $sort: { students: -1, name: 1 } },
      { $limit: 8 },
    ]),
    AssessmentAttempt.aggregate([
      { $match: { status: 'submitted', score: { $type: 'number' } } },
      { $group: {
        _id: null,
        attempts: { $sum: 1 },
        averageScore: { $avg: '$score' },
        passed: { $sum: { $cond: ['$passed', 1, 0] } },
      } },
    ]),
    OpportunityInteraction.aggregate([
      { $match: { kind: 'application' } },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
    CareerOpportunity.countDocuments({ type: 'internship', isPublished: true }),
  ]);
  const registrationMap = new Map(registrationRows.map((row) => [row._id, row.registrations]));
  const assessmentSummary = assessmentRows[0] || { attempts: 0, averageScore: 0, passed: 0 };
  const applicationMap = new Map(applicationRows.map((row) => [row._id, row.count]));
  const applications = [...applicationMap.values()].reduce((total, count) => total + count, 0);
  return res.json({
    stats: { students, activeStudents, pendingApprovals, publishedPortfolios: published, projects, certificates },
    analytics: {
      registrationTrend: monthKeys.map(({ key, label }) => ({ label, registrations: registrationMap.get(key) || 0 })),
      topSkills: topSkillRows,
      assessments: {
        attempts: assessmentSummary.attempts,
        averageScore: Math.round(assessmentSummary.averageScore || 0),
        passRate: assessmentSummary.attempts
          ? Math.round((assessmentSummary.passed / assessmentSummary.attempts) * 100)
          : 0,
      },
      placements: {
        internshipListings,
        applications,
        interviews: applicationMap.get('interview') || 0,
        selected: applicationMap.get('selected') || 0,
      },
    },
    recentStudents,
  });
}

async function activityLogs(_req, res) {
  const logs = await AuditLog.find({})
    .select('actorId action createdAt')
    .populate('actorId', 'name')
    .sort({ createdAt: -1 })
    .limit(12)
    .lean();
  return res.json({
    activities: logs.map((log) => ({
      id: log._id,
      actor: log.actorId?.name || 'Former account',
      action: log.action,
      createdAt: log.createdAt,
    })),
  });
}

async function listAdmins(_req, res) {
  const admins = await User.find({ role: 'admin', isPlatformOwner: { $ne: true } })
    .select('name email role isActive isPlatformOwner createdAt +permissions')
    .sort({ createdAt: -1 })
    .lean();
  return res.json({ admins });
}

async function createAdmin(req, res) {
  const { error, value } = adminSchema.validate(req.body, { abortEarly: false, stripUnknown: true });
  if (error) return res.status(400).json({ message: error.details.map((item) => item.message).join('; ') });
  const email = value.email.toLowerCase();
  if (await User.exists({ email })) return res.status(409).json({ message: 'An account with this email already exists' });
  const admin = await User.create({ ...value, email, role: 'admin' });
  await recordAuthEvent({ req, user: admin, eventType: 'account_created', succeeded: true });
  await AuditLog.create({
    actorId: req.user.id,
    action: 'admin_account_created',
    targetId: admin.id,
    details: { permissions: value.permissions },
  });
  return res.status(201).json({
    admin: { id: admin.id, name: admin.name, email: admin.email, role: admin.role, permissions: admin.permissions },
  });
}

async function updateAdminPermissions(req, res) {
  const { error, value } = Joi.object({
    permissions: Joi.array().items(Joi.string().valid(...adminPermissions)).unique().max(adminPermissions.length).required(),
  }).validate(req.body, { abortEarly: false, stripUnknown: true });
  if (error) return res.status(400).json({ message: error.details.map((item) => item.message).join('; ') });
  const admin = await User.findOneAndUpdate(
    { _id: req.params.id, role: 'admin', isPlatformOwner: { $ne: true } },
    { $set: { permissions: value.permissions } },
    { new: true, runValidators: true },
  ).select('name email role isActive isPlatformOwner +permissions');
  if (!admin) return res.status(404).json({ message: 'Admin account not found' });
  await AuditLog.create({
    actorId: req.user.id,
    action: 'admin_permissions_updated',
    targetId: admin.id,
    details: { permissions: value.permissions },
  });
  return res.json({ admin });
}

async function listUsers(req, res) {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));
  const q = String(req.query.q || '').trim().slice(0, 100);
  const status = String(req.query.status || 'all');
  const sortBy = String(req.query.sortBy || 'createdAt');
  const sortOrder = String(req.query.sortOrder || 'desc');
  if (!['all', 'active', 'disabled'].includes(status)) return res.status(400).json({ message: 'Unsupported account status filter' });
  if (!['name', 'createdAt'].includes(sortBy)) return res.status(400).json({ message: 'Unsupported student sort field' });
  if (!['asc', 'desc'].includes(sortOrder)) return res.status(400).json({ message: 'Unsupported student sort direction' });
  const filter = { role: 'student' };
  if (status === 'active') filter.isActive = true;
  if (status === 'disabled') filter.isActive = false;
  if (q) filter.$or = [{ name: new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') }, { email: new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') }];
  const [users, total] = await Promise.all([
    User.find(filter).select('name email isActive createdAt').sort({ [sortBy]: sortOrder === 'asc' ? 1 : -1 }).skip((page - 1) * limit).limit(limit).lean(),
    User.countDocuments(filter),
  ]);
  const activeUserIds = users.filter((user) => user.isActive).map((user) => user._id);
  const publicProfiles = activeUserIds.length
    ? await StudentProfile.find({
      userId: { $in: activeUserIds },
      isPublished: true,
      approvalStatus: 'approved',
    }).select('userId slug publicId').lean()
    : [];
  const publicSlugs = new Map(publicProfiles.map((profile) => [String(profile.userId), profile.publicId || profile.slug]));
  return res.json({
    users: users.map((user) => ({
      ...user,
      publicPortfolioSlug: publicSlugs.get(String(user._id)) || null,
    })),
    page,
    limit,
    total,
    sortBy,
    sortOrder,
    status,
  });
}

async function createStudent(req, res) {
  const { error, value } = studentProvisionSchema.validate(req.body, { abortEarly: false, stripUnknown: true });
  if (error) return res.status(400).json({ message: error.details.map((item) => item.message).join('; ') });
  const email = value.email.toLowerCase();
  if (await User.exists({ email })) return res.status(409).json({ message: 'An account with this email already exists' });
  const { user, workspace } = await createStudentWorkspace({
    ...value,
    email,
    createdBy: req.user.id,
  });
  await recordAuthEvent({ req, user, eventType: 'account_created', succeeded: true });
  await AuditLog.create({
    actorId: req.user.id,
    action: 'student_account_created',
    targetId: user.id,
    details: { workspaceId: workspace.id },
  });
  return res.status(201).json({
    user: { id: user.id, name: user.name, email: user.email, role: user.role, isActive: user.isActive, createdAt: user.createdAt },
  });
}

async function getStudent(req, res) {
  const user = await User.findOne({ _id: req.params.id, role: 'student' })
    .select('name email isActive createdAt')
    .lean();
  if (!user) return res.status(404).json({ message: 'Student account not found' });
  const [profile, items, academicRecord] = await Promise.all([
    StudentProfile.findOne({ userId: user._id }).lean(),
    PortfolioItem.find({ userId: user._id }).sort({ type: 1, createdAt: -1 }).lean(),
    StudentAcademicRecord.findOne({ userId: user._id }).lean(),
  ]);
  return res.json({
    student: user,
    profile,
    academicRecord,
    items: items.map(({ _id, type, payload, isPublic, createdAt, updatedAt }) => ({
      id: _id, type, payload, isPublic, createdAt, updatedAt,
    })),
  });
}

async function setUserStatus(req, res) {
  if (typeof req.body.isActive !== 'boolean') return res.status(400).json({ message: 'isActive must be a boolean' });
  const user = await User.findOneAndUpdate(
    { _id: req.params.id, role: 'student' },
    {
      $set: {
        isActive: req.body.isActive,
        accountStatus: req.body.isActive ? 'active' : 'inactive',
      },
      $inc: { authVersion: 1 },
    },
    { new: true },
  ).select('name email isActive accountStatus');
  if (!user) return res.status(404).json({ message: 'Student account not found' });
  if (!user.isActive) {
    await revokeUserSessions(user, req.user.id);
  }
  await AuditLog.create({
    actorId: req.user.id,
    action: user.isActive ? 'student_account_enabled' : 'student_account_disabled',
    targetId: user.id,
  });
  return res.json({ user });
}

async function getConfig(_req, res) {
  const config = await PlatformConfig.findOne({ key: 'platform' }) || new PlatformConfig();
  return res.json({ config });
}

async function updateConfig(req, res) {
  const { error, value } = configSchema.validate(req.body, { abortEarly: false, stripUnknown: true, convert: true });
  if (error) return res.status(400).json({ message: error.details.map((item) => item.message).join('; ') });
  const config = await PlatformConfig.findOneAndUpdate(
    { key: 'platform' },
    { $set: value, $setOnInsert: { key: 'platform' } },
    { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true },
  );
  await AuditLog.create({
    actorId: req.user.id,
    action: 'platform_configuration_updated',
    targetId: config.id,
    details: { fields: Object.keys(value) },
  });
  return res.json({ config });
}

module.exports = {
  activityLogs,
  createAdmin,
  createStudent,
  getConfig,
  getStudent,
  listAdmins,
  listUsers,
  overview,
  setUserStatus,
  updateAdminPermissions,
  updateConfig,
};
