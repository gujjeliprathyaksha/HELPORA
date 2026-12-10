const CareerOpportunity = require('../models/CareerOpportunity');
const OpportunityInteraction = require('../models/OpportunityInteraction');
const PortfolioItem = require('../models/PortfolioItem');
const AuditLog = require('../models/AuditLog');
const Notification = require('../models/Notification');
const { workspaceOwnerFilter } = require('../utils/workspace');

function parseHttpUrl(value) {
  if (!value) return '';
  try {
    const url = new URL(value);
    if (!['http:', 'https:'].includes(url.protocol)) return '';
    return url.toString();
  } catch {
    return '';
  }
}

function normalizeSkills(values = []) {
  return [...new Set(values.map((value) => String(value).trim().toLowerCase()).filter(Boolean))];
}

async function list(req, res) {
  const { q = '', type = '', location = '', skill = '', page = 1, limit = 12, includeExpired = 'false' } = req.query;
  const filter = { isPublished: true };
  if (type) filter.type = type;
  if (location) filter.location = new RegExp(location.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
  if (skill) filter.requiredSkills = new RegExp(skill.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
  if (includeExpired !== 'true') filter.$or = [{ deadline: null }, { deadline: { $gte: new Date() } }];
  if (q) filter.$text = { $search: q };
  const currentPage = Math.max(1, Number(page) || 1);
  const pageSize = Math.min(50, Math.max(1, Number(limit) || 12));
  const [items, total] = await Promise.all([
    CareerOpportunity.find(filter).sort({ deadline: 1, createdAt: -1 }).skip((currentPage - 1) * pageSize).limit(pageSize).lean(),
    CareerOpportunity.countDocuments(filter),
  ]);

  let interactions = [];
  if (req.user?.role === 'student') {
    interactions = await OpportunityInteraction.find({
      ...workspaceOwnerFilter(req.user, 'studentId'),
      opportunityId: { $in: items.map((item) => item._id) },
    }).lean();
  }
  const interactionMap = new Map(interactions.map((item) => [`${item.opportunityId}:${item.kind}`, item]));
  const studentSkills = req.user?.role === 'student'
    ? await PortfolioItem.find({ ...workspaceOwnerFilter(req.user), type: 'skill', isPublic: true }).lean()
    : [];
  const skillSet = new Set(normalizeSkills(studentSkills.map((item) => item.payload.name)));

  const enriched = items.map((item) => {
    const required = normalizeSkills(item.requiredSkills);
    const matched = required.filter((skillName) => skillSet.has(skillName));
    const missing = required.filter((skillName) => !skillSet.has(skillName));
    const matchPercentage = required.length ? Math.round((matched.length / required.length) * 100) : 0;
    const bookmark = interactionMap.get(`${item._id}:bookmark`) || null;
    const application = interactionMap.get(`${item._id}:application`) || null;
    return {
      ...item,
      id: item._id,
      matchPercentage,
      matchedSkills: matched,
      missingSkills: missing,
      isSaved: Boolean(bookmark),
      applicationStatus: application?.status || null,
    };
  });

  return res.json({ items: enriched, page: currentPage, limit: pageSize, total, pages: Math.ceil(total / pageSize) });
}

async function detail(req, res) {
  const item = await CareerOpportunity.findOne({ _id: req.params.id, isPublished: true }).lean();
  if (!item) return res.status(404).json({ message: 'Opportunity not found' });
  return res.json({ opportunity: item });
}

async function adminList(req, res) {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));
  const filter = {};
  if (req.query.status === 'published') filter.isPublished = true;
  if (req.query.status === 'draft') filter.isPublished = false;
  if (req.query.status === 'expired') filter.deadline = { $lt: new Date() };
  if (req.query.q) filter.$or = [
    { title: new RegExp(req.query.q, 'i') },
    { company: new RegExp(req.query.q, 'i') },
  ];
  const [items, total] = await Promise.all([
    CareerOpportunity.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    CareerOpportunity.countDocuments(filter),
  ]);
  return res.json({ items, page, limit, total, pages: Math.ceil(total / limit) });
}

async function create(req, res) {
  const payload = req.body;
  const applicationUrl = parseHttpUrl(payload.applicationUrl);
  if (payload.applicationUrl && !applicationUrl) {
    return res.status(400).json({ message: 'Application URL must use HTTP or HTTPS' });
  }
  const opportunity = await CareerOpportunity.create({
    ...payload,
    applicationUrl,
    requiredSkills: normalizeSkills(payload.requiredSkills),
    preferredSkills: normalizeSkills(payload.preferredSkills),
    createdBy: req.user.id,
  });
  await AuditLog.create({
    actorId: req.user.id,
    action: 'opportunity_created',
    targetId: opportunity.id,
    details: { title: opportunity.title, company: opportunity.company },
  });
  return res.status(201).json({ opportunity });
}

async function update(req, res) {
  const payload = req.body;
  if (payload.applicationUrl) {
    payload.applicationUrl = parseHttpUrl(payload.applicationUrl);
    if (!payload.applicationUrl) return res.status(400).json({ message: 'Application URL must use HTTP or HTTPS' });
  }
  if (payload.requiredSkills) payload.requiredSkills = normalizeSkills(payload.requiredSkills);
  if (payload.preferredSkills) payload.preferredSkills = normalizeSkills(payload.preferredSkills);
  const opportunity = await CareerOpportunity.findByIdAndUpdate(
    req.params.id,
    { $set: { ...payload, updatedBy: req.user.id } },
    { new: true, runValidators: true },
  );
  if (!opportunity) return res.status(404).json({ message: 'Opportunity not found' });
  await AuditLog.create({
    actorId: req.user.id,
    action: 'opportunity_updated',
    targetId: opportunity.id,
    details: { fields: Object.keys(payload) },
  });
  return res.json({ opportunity });
}

async function remove(req, res) {
  const opportunity = await CareerOpportunity.findByIdAndDelete(req.params.id);
  if (!opportunity) return res.status(404).json({ message: 'Opportunity not found' });
  await Promise.all([
    OpportunityInteraction.deleteMany({ opportunityId: opportunity.id }),
    AuditLog.create({
      actorId: req.user.id,
      action: 'opportunity_deleted',
      targetId: opportunity.id,
      details: { title: opportunity.title },
    }),
  ]);
  return res.json({ message: 'Opportunity deleted' });
}

async function bookmark(req, res) {
  const opportunity = await CareerOpportunity.findOne({ _id: req.params.id, isPublished: true });
  if (!opportunity) return res.status(404).json({ message: 'Opportunity not found' });
  const interaction = await OpportunityInteraction.findOneAndUpdate(
    { ...workspaceOwnerFilter(req.user, 'studentId'), opportunityId: opportunity.id, kind: 'bookmark' },
    { $setOnInsert: { ...workspaceOwnerFilter(req.user, 'studentId'), opportunityId: opportunity.id, kind: 'bookmark', status: 'saved' } },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  );
  return res.json({ bookmarked: true, interaction });
}

async function unbookmark(req, res) {
  await OpportunityInteraction.deleteOne({ ...workspaceOwnerFilter(req.user, 'studentId'), opportunityId: req.params.id, kind: 'bookmark' });
  return res.json({ bookmarked: false });
}

async function apply(req, res) {
  const opportunity = await CareerOpportunity.findOne({ _id: req.params.id, isPublished: true });
  if (!opportunity) return res.status(404).json({ message: 'Opportunity not found' });
  if (opportunity.deadline && opportunity.deadline < new Date()) {
    return res.status(400).json({ message: 'The application deadline has passed' });
  }
  let interaction;
  try {
    interaction = await OpportunityInteraction.findOneAndUpdate(
      { ...workspaceOwnerFilter(req.user, 'studentId'), opportunityId: opportunity.id, kind: 'application' },
      {
        $setOnInsert: {
          ...workspaceOwnerFilter(req.user, 'studentId'),
          opportunityId: opportunity.id,
          kind: 'application',
          status: 'applied',
          applicationUrlUsed: opportunity.applicationUrl,
          statusHistory: [{ status: 'applied', changedAt: new Date(), changedBy: req.user.id }],
        },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true, rawResult: false },
    );
  } catch (error) {
    if (error.code === 11000) throw error;
    throw error;
  }
  await Notification.create({
    userId: req.user.id,
    ...(req.user.workspaceId ? { workspaceId: req.user.workspaceId } : {}),
    relatedId: opportunity.id,
    recipientRole: 'student',
    type: 'opportunity_application',
    title: 'Opportunity application tracked',
    message: `You recorded an application for ${opportunity.title} at ${opportunity.company}.`,
    link: '/dashboard/opportunities',
  });
  return res.status(201).json({ application: interaction });
}

async function applications(req, res) {
  const items = await OpportunityInteraction.find(workspaceOwnerFilter(req.user, 'studentId'))
    .populate('opportunityId')
    .sort({ updatedAt: -1 })
    .lean();
  return res.json({ items });
}

async function updateApplicationStatus(req, res) {
  const allowed = ['applied', 'shortlisted', 'interview', 'selected', 'rejected'];
  if (!allowed.includes(req.body.status)) return res.status(400).json({ message: 'Invalid application status' });
  const interaction = await OpportunityInteraction.findOne({
    _id: req.params.applicationId,
    ...workspaceOwnerFilter(req.user, 'studentId'),
    kind: 'application',
  });
  if (!interaction) return res.status(404).json({ message: 'Application not found' });
  interaction.status = req.body.status;
  interaction.statusHistory.push({ status: req.body.status, changedAt: new Date(), changedBy: req.user.id });
  await interaction.save();
  return res.json({ application: interaction });
}

async function recommendations(req, res) {
  req.query.limit = '50';
  const skillItems = await PortfolioItem.find({ ...workspaceOwnerFilter(req.user), type: 'skill', isPublic: true }).lean();
  const skillSet = normalizeSkills(skillItems.map((item) => item.payload.name));
  const opportunities = await CareerOpportunity.find({
    isPublished: true,
    $or: [{ deadline: null }, { deadline: { $gte: new Date() } }],
  }).sort({ deadline: 1, createdAt: -1 }).lean();
  const ranked = opportunities.map((item) => {
    const required = normalizeSkills(item.requiredSkills);
    const matched = required.filter((skill) => skillSet.has(skill));
    const missing = required.filter((skill) => !skillSet.has(skill));
    const matchPercentage = required.length ? Math.round((matched.length / required.length) * 100) : 0;
    return { ...item, id: item._id, matchPercentage, matchedSkills: matched, missingSkills: missing };
  }).sort((a, b) => b.matchPercentage - a.matchPercentage);
  return res.json({ items: ranked.slice(0, 50), studentSkills: [...skillSet] });
}

async function adminStats(req, res) {
  const [published, expired, applications, bookmarks] = await Promise.all([
    CareerOpportunity.countDocuments({ isPublished: true, $or: [{ deadline: null }, { deadline: { $gte: new Date() } }] }),
    CareerOpportunity.countDocuments({ deadline: { $lt: new Date() } }),
    OpportunityInteraction.countDocuments({ kind: 'application' }),
    OpportunityInteraction.countDocuments({ kind: 'bookmark' }),
  ]);
  const statusCounts = await OpportunityInteraction.aggregate([
    { $match: { kind: 'application' } },
    { $group: { _id: '$status', count: { $sum: 1 } } },
  ]);
  return res.json({ stats: { published, expired, applications, bookmarks, statusCounts } });
}

module.exports = {
  list,
  detail,
  adminList,
  create,
  update,
  remove,
  bookmark,
  unbookmark,
  apply,
  applications,
  updateApplicationStatus,
  recommendations,
  adminStats,
};
