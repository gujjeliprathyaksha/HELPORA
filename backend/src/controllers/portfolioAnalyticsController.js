const crypto = require('crypto');
const mongoose = require('mongoose');
const StudentProfile = require('../models/StudentProfile');
const AnalyticsEvent = require('../models/PortfolioAnalyticsEvent');
const PortfolioVisit = require('../models/PortfolioVisit');
const PortfolioItem = require('../models/PortfolioItem');
const User = require('../models/User');
const { ensurePublicId } = require('../utils/publicId');
const { workspaceOwnerFilter } = require('../utils/workspace');

function qrPayload(profile) {
  const qrVersion = Math.max(1, Number(profile.theme?.qrVersion) || 1);
  const baseUrl = process.env.FRONTEND_BASE_URL || process.env.CLIENT_URL;
  if (!baseUrl) throw new Error('FRONTEND_BASE_URL must be configured before generating portfolio QR codes');
  let clientUrl;
  try {
    clientUrl = new URL(baseUrl);
  } catch {
    throw new Error('CLIENT_URL must be a valid HTTP or HTTPS URL');
  }
  if (!['http:', 'https:'].includes(clientUrl.protocol)) {
    throw new Error('CLIENT_URL must be a valid HTTP or HTTPS URL');
  }
  const origin = clientUrl.origin;
  const canonicalUrl = `${origin}/portfolio/${encodeURIComponent(profile.publicId || profile.slug)}`;
  return {
    publicUrl: `${canonicalUrl}?qrVersion=${qrVersion}`,
    canonicalUrl,
    qrVersion,
  };
}

function dayKey(date = new Date()) {
  return date.toISOString().slice(0, 10);
}

function visitorHash(req) {
  const secret = process.env.JWT_SECRET || 'portfolio-analytics';
  const input = `${req.ip || ''}:${req.get('user-agent') || ''}`;
  return crypto.createHmac('sha256', secret).update(input).digest('hex');
}

async function recordPublic(req, res) {
  const profile = await StudentProfile.findOne({
    $or: [{ slug: req.params.slug }, { publicId: req.params.slug }],
    isPublished: true,
    approvalStatus: 'approved',
  });
  if (!profile) return res.status(404).json({ message: 'Published portfolio not found' });
  const allowed = ['portfolio_view', 'section_view', 'project_view', 'share', 'qr_visit', 'resume_download'];
  if (!allowed.includes(req.body.eventType)) return res.status(400).json({ message: 'Invalid analytics event' });
  await AnalyticsEvent.create({
    ownerId: profile.userId,
    ...(profile.workspaceId ? { workspaceId: profile.workspaceId } : {}),
    profileId: profile.id,
    eventType: req.body.eventType,
    target: String(req.body.target || '').slice(0, 160),
    visitorHash: visitorHash(req),
    day: dayKey(),
    source: ['qr', 'share'].includes(req.body.source) ? req.body.source : 'direct',
  });
  return res.status(201).json({ recorded: true });
}

async function mine(req, res) {
  const ownerFilter = workspaceOwnerFilter(req.user);
  const profile = await StudentProfile.findOne(ownerFilter);
  if (!profile) return res.status(404).json({ message: 'Student profile not found' });
  const days = Math.min(365, Math.max(7, Number(req.query.days) || 30));
  const from = new Date();
  from.setUTCDate(from.getUTCDate() - days);
  const fromDay = dayKey(from);
  const events = await AnalyticsEvent.find({
    ownerId: req.user.id,
    ...(req.user.workspaceId ? { workspaceId: req.user.workspaceId } : {}),
    day: { $gte: fromDay },
  }).sort({ createdAt: -1 }).lean();
  const [visitRows, projectItems] = await Promise.all([
    PortfolioVisit.find({ ...workspaceOwnerFilter(req.user, 'ownerId'), day: { $gte: fromDay } }).lean(),
    PortfolioItem.find({ ...ownerFilter, type: 'project' }).lean(),
  ]);
  const dailyMap = new Map();
  for (const visit of visitRows) dailyMap.set(visit.day, (dailyMap.get(visit.day) || 0) + 1);
  for (const event of events) if (event.eventType === 'portfolio_view') {
    dailyMap.set(event.day, (dailyMap.get(event.day) || 0));
  }
  const daily = [];
  for (let index = days - 1; index >= 0; index -= 1) {
    const date = new Date();
    date.setUTCDate(date.getUTCDate() - index);
    const key = dayKey(date);
    daily.push({ day: key, views: dailyMap.get(key) || 0 });
  }
  const sectionCounts = new Map();
  const projectCounts = new Map();
  let shares = 0;
  let qrVisits = 0;
  for (const event of events) {
    if (event.eventType === 'section_view') sectionCounts.set(event.target, (sectionCounts.get(event.target) || 0) + 1);
    if (event.eventType === 'project_view') projectCounts.set(event.target, (projectCounts.get(event.target) || 0) + 1);
    if (event.eventType === 'share') shares += 1;
    if (event.eventType === 'qr_visit') qrVisits += 1;
  }
  const projectMap = new Map(projectItems.map((item) => [item.id, item.payload.title || 'Project']));
  const mostViewedSections = [...sectionCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10).map(([name, views]) => ({ name, views }));
  const mostViewedProjects = [...projectCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10).map(([id, views]) => ({
    id,
    title: projectMap.get(id) || id,
    views,
  }));
  const uniqueVisitors = new Set(events.map((event) => event.visitorHash).filter(Boolean)).size;
  const totalViews = visitRows.reduce((sum, row) => sum + 1, 0) + events.filter((event) => event.eventType === 'portfolio_view').length;
  return res.json({
    summary: { totalViews, uniqueVisitors, shares, qrVisits },
    daily,
    mostViewedSections,
    mostViewedProjects,
    recent: events.slice(0, 25),
  });
}

async function adminOverview(req, res) {
  const [profiles, projects, certificates, opportunities, events, visits] = await Promise.all([
    StudentProfile.countDocuments({}),
    PortfolioItem.countDocuments({ type: 'project' }),
    PortfolioItem.countDocuments({ type: 'certification' }),
    require('../models/CareerOpportunity').countDocuments({ isPublished: true }),
    AnalyticsEvent.countDocuments({}),
    PortfolioVisit.countDocuments({}),
  ]);
  return res.json({
    overview: {
      registeredPortfolios: profiles,
      activePublished: await StudentProfile.countDocuments({ isPublished: true, approvalStatus: 'approved' }),
      projects,
      certificates,
      publishedOpportunities: opportunities,
      platformViews: events + visits,
    },
  });
}

async function profileQr(req, res) {
  let profile = await StudentProfile.findOne({
    ...workspaceOwnerFilter(req.user),
    isPublished: true,
    approvalStatus: 'approved',
  });
  if (!profile) return res.status(409).json({ message: 'Portfolio approval and publishing are required before QR sharing' });
  await ensurePublicId(profile);
  return res.json(qrPayload(profile));
}

async function regenerateQr(req, res) {
  const profile = await StudentProfile.findOne({
    ...workspaceOwnerFilter(req.user),
    isPublished: true,
    approvalStatus: 'approved',
  });
  if (!profile) return res.status(409).json({ message: 'Portfolio approval and publishing are required before QR sharing' });
  await ensurePublicId(profile);
  const qrVersion = Math.max(1, Number(profile.theme?.qrVersion) || 1);
  if (qrVersion >= 100000) return res.status(409).json({ message: 'QR refresh limit reached' });
  profile.theme.qrVersion = qrVersion + 1;
  await profile.save();
  return res.json(qrPayload(profile));
}

async function adminProfileQr(req, res) {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: 'Invalid student ID' });
  }
  const student = await User.findOne({ _id: req.params.id, role: 'student', isActive: true }).select('_id').lean();
  if (!student) return res.status(404).json({ message: 'Active student account not found' });
  let profile = await StudentProfile.findOne({
    userId: student._id,
    isPublished: true,
    approvalStatus: 'approved',
  });
  if (!profile) return res.status(409).json({ message: 'Student portfolio is not approved and published' });
  await ensurePublicId(profile);
  return res.json(qrPayload(profile));
}

async function adminRegenerateQr(req, res) {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: 'Invalid student ID' });
  }
  const student = await User.findOne({ _id: req.params.id, role: 'student', isActive: true }).select('_id').lean();
  if (!student) return res.status(404).json({ message: 'Active student account not found' });
  const profile = await StudentProfile.findOne({
    userId: student._id,
    isPublished: true,
    approvalStatus: 'approved',
  });
  if (!profile) return res.status(409).json({ message: 'Student portfolio is not approved and published' });
  await ensurePublicId(profile);
  const qrVersion = Math.max(1, Number(profile.theme?.qrVersion) || 1);
  if (qrVersion >= 100000) return res.status(409).json({ message: 'QR refresh limit reached' });
  profile.theme.qrVersion = qrVersion + 1;
  await profile.save();
  return res.json(qrPayload(profile));
}

module.exports = {
  adminOverview,
  adminProfileQr,
  adminRegenerateQr,
  mine,
  profileQr,
  recordPublic,
  regenerateQr,
};
