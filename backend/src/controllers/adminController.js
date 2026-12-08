const User = require('../models/User');
const StudentProfile = require('../models/StudentProfile');
const PortfolioItem = require('../models/PortfolioItem');
const PlatformConfig = require('../models/PlatformConfig');
const AuditLog = require('../models/AuditLog');
const Joi = require('joi');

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
  const [students, activeStudents, pendingApprovals, published, projects, certificates, recentStudents] = await Promise.all([
    User.countDocuments({ role: 'student' }),
    User.countDocuments({ role: 'student', isActive: true }),
    StudentProfile.countDocuments({ approvalStatus: 'pending' }),
    StudentProfile.countDocuments({ isPublished: true, approvalStatus: 'approved' }),
    PortfolioItem.countDocuments({ type: 'project' }),
    PortfolioItem.countDocuments({ type: 'certification' }),
    User.find({ role: 'student' }).select('name email isActive createdAt').sort({ createdAt: -1 }).limit(8).lean(),
  ]);
  return res.json({
    stats: { students, activeStudents, pendingApprovals, publishedPortfolios: published, projects, certificates },
    recentStudents,
  });
}

async function listUsers(req, res) {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));
  const q = String(req.query.q || '').trim().slice(0, 100);
  const filter = { role: 'student' };
  if (q) filter.$or = [{ name: new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') }, { email: new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') }];
  const [users, total] = await Promise.all([
    User.find(filter).select('name email isActive createdAt').sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    User.countDocuments(filter),
  ]);
  return res.json({ users, page, limit, total });
}

async function getStudent(req, res) {
  const user = await User.findOne({ _id: req.params.id, role: 'student' })
    .select('name email isActive createdAt')
    .lean();
  if (!user) return res.status(404).json({ message: 'Student account not found' });
  const [profile, items] = await Promise.all([
    StudentProfile.findOne({ userId: user._id }).lean(),
    PortfolioItem.find({ userId: user._id }).sort({ type: 1, createdAt: -1 }).lean(),
  ]);
  return res.json({
    student: user,
    profile,
    items: items.map(({ _id, type, payload, isPublic, createdAt, updatedAt }) => ({
      id: _id, type, payload, isPublic, createdAt, updatedAt,
    })),
  });
}

async function setUserStatus(req, res) {
  if (typeof req.body.isActive !== 'boolean') return res.status(400).json({ message: 'isActive must be a boolean' });
  const user = await User.findOneAndUpdate(
    { _id: req.params.id, role: 'student' },
    { $set: { isActive: req.body.isActive } },
    { new: true },
  ).select('name email isActive');
  if (!user) return res.status(404).json({ message: 'Student account not found' });
  await AuditLog.create({
    actorId: req.user.id,
    action: user.isActive ? 'student_account_enabled' : 'student_account_disabled',
    targetId: user.id,
    ip: req.ip,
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
    ip: req.ip,
  });
  return res.json({ config });
}

module.exports = { getConfig, getStudent, listUsers, overview, setUserStatus, updateConfig };
