const Joi = require('joi');
const PortfolioItem = require('../models/PortfolioItem');
const { moveToDraftAfterChange } = require('../services/portfolioReviewService');
const { workspaceFields, workspaceOwnerFilter } = require('../utils/workspace');

const schemas = {
  skill: Joi.object({ name: Joi.string().trim().min(1).max(100).required(), category: Joi.string().trim().min(1).max(100).required(), level: Joi.number().min(0).max(100), isPublic: Joi.boolean() }),
  project: Joi.object({
    title: Joi.string().trim().min(1).max(200).required(),
    description: Joi.string().max(5000).allow(''),
    problem: Joi.string().max(3000).allow(''),
    solution: Joi.string().max(3000).allow(''),
    architecture: Joi.string().max(3000).allow(''),
    architectureNodes: Joi.array().items(Joi.object({
      id: Joi.string().trim().pattern(/^[a-z0-9-]{1,40}$/).required(),
      label: Joi.string().trim().min(1).max(80).required(),
      category: Joi.string().valid('frontend', 'backend', 'database', 'api', 'technology').required(),
    })).max(30).unique('id'),
    architectureEdges: Joi.array().items(Joi.object({
      from: Joi.string().trim().pattern(/^[a-z0-9-]{1,40}$/).required(),
      to: Joi.string().trim().pattern(/^[a-z0-9-]{1,40}$/).required(),
      label: Joi.string().trim().max(80).allow(''),
    })).max(60),
    results: Joi.string().max(3000).allow(''),
    category: Joi.string().trim().max(100).allow(''),
    technologies: Joi.array().items(Joi.string().max(100)).max(50),
    url: Joi.string().uri({ scheme: ['http', 'https'] }).allow(''),
    repositoryUrl: Joi.string().uri({ scheme: ['http', 'https'] }).allow(''),
    isPublic: Joi.boolean(),
  }).custom((project, helpers) => {
    const nodeIds = new Set((project.architectureNodes || []).map((node) => node.id));
    if ((project.architectureEdges || []).some((edge) => !nodeIds.has(edge.from) || !nodeIds.has(edge.to))) {
      return helpers.error('any.invalid', { message: 'Architecture connections must reference existing nodes' });
    }
    return project;
  }),
  education: Joi.object({ institution: Joi.string().trim().min(1).max(200).required(), degree: Joi.string().max(150).allow(''), department: Joi.string().max(150).allow(''), startYear: Joi.number().integer().min(1900).max(2200), endYear: Joi.number().integer().min(1900).max(2200).allow(null), description: Joi.string().max(3000).allow(''), isPublic: Joi.boolean() }),
  certification: Joi.object({ name: Joi.string().trim().min(1).max(200).required(), issuer: Joi.string().max(200).allow(''), category: Joi.string().max(100).allow(''), issueDate: Joi.date().iso().allow(null), credentialUrl: Joi.string().uri({ scheme: ['http', 'https'] }).allow(''), isPublic: Joi.boolean() }),
  experience: Joi.object({ role: Joi.string().trim().min(1).max(200).required(), organization: Joi.string().max(200).allow(''), type: Joi.string().max(100).allow(''), startDate: Joi.date().iso().allow(null), endDate: Joi.date().iso().allow(null), description: Joi.string().max(5000).allow(''), isPublic: Joi.boolean() }),
  internship: Joi.object({ role: Joi.string().trim().min(1).max(200).required(), organization: Joi.string().trim().min(1).max(200).required(), startDate: Joi.date().iso().allow(null), endDate: Joi.date().iso().allow(null), description: Joi.string().max(5000).allow(''), skills: Joi.array().items(Joi.string().max(100)).max(50), isPublic: Joi.boolean() }),
  fellowship: Joi.object({ name: Joi.string().trim().min(1).max(200).required(), organization: Joi.string().max(200).allow(''), startDate: Joi.date().iso().allow(null), endDate: Joi.date().iso().allow(null), description: Joi.string().max(5000).allow(''), documentUrl: Joi.string().uri({ scheme: ['http', 'https'] }).allow(''), isPublic: Joi.boolean() }),
  achievement: Joi.object({ title: Joi.string().trim().min(1).max(200).required(), type: Joi.string().max(100).allow(''), organization: Joi.string().max(200).allow(''), date: Joi.date().iso().allow(null), description: Joi.string().max(3000).allow(''), isPublic: Joi.boolean() }),
  'social-link': Joi.object({ platform: Joi.string().trim().min(1).max(100).required(), label: Joi.string().max(100).allow(''), url: Joi.string().uri({ scheme: ['http', 'https'] }).required(), isPublic: Joi.boolean() }),
  'career-preference': Joi.object({ jobTitle: Joi.string().max(150).allow(''), location: Joi.string().max(150).allow(''), employmentType: Joi.string().max(100).allow(''), remote: Joi.boolean(), isPublic: Joi.boolean() }),
  blog: Joi.object({ title: Joi.string().trim().min(1).max(200).required(), category: Joi.string().max(100).allow(''), excerpt: Joi.string().max(500).allow(''), content: Joi.string().trim().min(1).max(20000).required(), tags: Joi.array().items(Joi.string().trim().max(40)).max(20), featuredImage: Joi.string().uri({ scheme: ['http', 'https'] }).allow(''), status: Joi.string().valid('draft', 'published').default('draft'), isPublic: Joi.boolean() }),
  testimonial: Joi.object({ name: Joi.string().trim().min(1).max(120).required(), role: Joi.string().max(150).allow(''), organization: Joi.string().max(150).allow(''), quote: Joi.string().trim().min(1).max(2000).required(), date: Joi.date().iso().allow(null), isPublic: Joi.boolean() }),
  learning: Joi.object({ title: Joi.string().trim().min(1).max(200).required(), skill: Joi.string().trim().max(100).allow(''), goal: Joi.string().max(1000).allow(''), milestone: Joi.string().max(300).allow(''), activity: Joi.string().max(1000).allow(''), progress: Joi.number().integer().min(0).max(100).default(0), practicedAt: Joi.date().iso().allow(null), notes: Joi.string().max(3000).allow(''), isPublic: Joi.boolean() }),
  'code-example': Joi.object({
    title: Joi.string().trim().min(1).max(160).required(),
    language: Joi.string().valid('javascript', 'jsx', 'json').required(),
    description: Joi.string().max(1000).allow(''),
    code: Joi.string().min(1).max(20000).required(),
    category: Joi.string().trim().max(80).allow(''),
    tags: Joi.array().items(Joi.string().trim().max(40)).max(15),
  }),
  'interview-question': Joi.object({
    question: Joi.string().trim().min(5).max(2000).required(),
    answer: Joi.string().trim().min(1).max(10000).required(),
    explanation: Joi.string().max(5000).allow(''),
    category: Joi.string().trim().min(1).max(80).required(),
    difficulty: Joi.string().valid('beginner', 'intermediate', 'advanced').default('intermediate'),
    challenge: Joi.string().max(5000).allow(''),
    tags: Joi.array().items(Joi.string().trim().max(40)).max(15),
    attempts: Joi.number().integer().min(0).max(10000).default(0),
    mastered: Joi.boolean().default(false),
    lastPracticedAt: Joi.date().iso().allow(null).default(null),
  }),
  'skill-verification': Joi.object({
    skill: Joi.string().trim().min(1).max(100).required(),
    evidenceType: Joi.string().valid('certificate', 'repository', 'project', 'link').required(),
    evidenceUrl: Joi.string().uri({ scheme: ['http', 'https'] }).required(),
    projectTitle: Joi.string().trim().max(160).allow(''),
    notes: Joi.string().max(2000).allow(''),
  }),
};
const translationSchema = Joi.object().pattern(
  /^(title|name|role|institution|degree|department|headline|description|problem|solution|architecture|results|category|organization|issuer|quote|content|excerpt|goal|milestone|activity|notes|jobTitle|location|platform|label)$/,
  Joi.string().max(20000).allow(''),
).min(1).max(30);
const itemTranslations = Joi.object({
  en: translationSchema,
  te: translationSchema,
  hi: translationSchema,
}).max(3);
for (const [type, schema] of Object.entries(schemas)) {
  schemas[type] = schema.append({ translations: itemTranslations });
}
const allowedTypes = Object.keys(schemas);
const privateManagementTypes = new Set(['code-example', 'interview-question']);
const dashboardOnlyTypes = new Set([...privateManagementTypes, 'skill-verification']);

function checkedPayload(type, payload) {
  const schema = schemas[type];
  if (!schema) return { error: 'Unsupported portfolio section' };
  const { error, value } = schema.validate(payload, { abortEarly: false, stripUnknown: true, convert: true });
  return error
    ? { error: error.details.map((item) => item.message).join('; ') }
    : { value };
}

async function listMine(req, res) {
  const { type } = req.params;
  if (!allowedTypes.includes(type)) return res.status(400).json({ message: 'Unsupported portfolio section' });
  const items = await PortfolioItem.find({ ...workspaceOwnerFilter(req.user), type }).sort({ createdAt: -1 }).lean();
  return res.json({ items: items.map(({ _id, payload, isPublic, createdAt, updatedAt }) => ({ id: _id, ...payload, isPublic, createdAt, updatedAt })) });
}

async function create(req, res) {
  const { type } = req.params;
  const validated = checkedPayload(type, req.body.payload);
  if (validated.error) return res.status(400).json({ message: validated.error });
  const count = await PortfolioItem.countDocuments({ ...workspaceOwnerFilter(req.user), type });
  if (count >= 500) return res.status(409).json({ message: 'This section reached its 500-item storage limit' });
  if (!dashboardOnlyTypes.has(type)) await moveToDraftAfterChange(req.user.id, 'Portfolio content was updated.', req.user.workspaceId);
  const item = await PortfolioItem.create({
    userId: req.user.id,
    ...workspaceFields(req.user),
    type,
    payload: type === 'skill-verification' ? { ...validated.value, status: 'pending', reviewerNote: '' } : validated.value,
    isPublic: dashboardOnlyTypes.has(type) ? false : req.body.isPublic !== false && validated.value.isPublic !== false,
  });
  return res.status(201).json({ item: { id: item.id, ...item.payload, isPublic: item.isPublic } });
}

async function update(req, res) {
  const { type } = req.params;
  const validated = checkedPayload(type, req.body.payload);
  if (validated.error) return res.status(400).json({ message: validated.error });
  const item = await PortfolioItem.findOne({ _id: req.params.id, ...workspaceOwnerFilter(req.user), type });
  if (!item) return res.status(404).json({ message: 'Portfolio item not found' });
  const isSkillEvidence = type === 'skill-verification';
  const changedEvidence = isSkillEvidence
    && ['skill', 'evidenceType', 'evidenceUrl', 'projectTitle'].some((field) => validated.value[field] !== item.payload[field]);
  const nextEvidencePublic = isSkillEvidence
    && !changedEvidence
    && item.payload.status === 'verified'
    && (typeof req.body.isPublic === 'boolean' ? req.body.isPublic : item.isPublic);
  if (isSkillEvidence && item.payload.status === 'verified') {
    if (item.isPublic !== nextEvidencePublic) await moveToDraftAfterChange(req.user.id, 'Verified skill evidence visibility was updated.', req.user.workspaceId);
  } else if (!dashboardOnlyTypes.has(type)) {
    await moveToDraftAfterChange(req.user.id, 'Portfolio content was updated.', req.user.workspaceId);
  }
  if (type === 'skill-verification') {
    item.payload = {
      ...validated.value,
      status: changedEvidence ? 'pending' : item.payload.status,
      reviewerNote: changedEvidence ? '' : item.payload.reviewerNote || '',
    };
    item.isPublic = nextEvidencePublic;
  } else {
    item.payload = validated.value;
    item.isPublic = privateManagementTypes.has(type) ? false : req.body.isPublic !== false && validated.value.isPublic !== false;
  }
  await item.save();
  return res.json({ item: { id: item.id, ...item.payload, isPublic: item.isPublic } });
}

async function remove(req, res) {
  const item = await PortfolioItem.findOne({ _id: req.params.id, ...workspaceOwnerFilter(req.user), type: req.params.type });
  if (!item) return res.status(404).json({ message: 'Portfolio item not found' });
  if (!privateManagementTypes.has(req.params.type) && (req.params.type !== 'skill-verification' || item.isPublic)) {
    await moveToDraftAfterChange(req.user.id, 'Portfolio content was updated.', req.user.workspaceId);
  }
  await item.deleteOne();
  return res.json({ deleted: true });
}

module.exports = { create, listMine, remove, update };
