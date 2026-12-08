const Joi = require('joi');
const PortfolioItem = require('../models/PortfolioItem');
const { moveToDraftAfterChange } = require('../services/portfolioReviewService');

const schemas = {
  skill: Joi.object({ name: Joi.string().trim().min(1).max(100).required(), category: Joi.string().trim().min(1).max(100).required(), level: Joi.number().min(0).max(100), isPublic: Joi.boolean() }),
  project: Joi.object({ title: Joi.string().trim().min(1).max(200).required(), description: Joi.string().max(5000).allow(''), category: Joi.string().trim().max(100).allow(''), technologies: Joi.array().items(Joi.string().max(100)).max(50), url: Joi.string().uri({ scheme: ['http', 'https'] }).allow(''), repositoryUrl: Joi.string().uri({ scheme: ['http', 'https'] }).allow(''), isPublic: Joi.boolean() }),
  education: Joi.object({ institution: Joi.string().trim().min(1).max(200).required(), degree: Joi.string().max(150).allow(''), department: Joi.string().max(150).allow(''), startYear: Joi.number().integer().min(1900).max(2200), endYear: Joi.number().integer().min(1900).max(2200).allow(null), description: Joi.string().max(3000).allow(''), isPublic: Joi.boolean() }),
  certification: Joi.object({ name: Joi.string().trim().min(1).max(200).required(), issuer: Joi.string().max(200).allow(''), category: Joi.string().max(100).allow(''), issueDate: Joi.date().iso().allow(null), credentialUrl: Joi.string().uri({ scheme: ['http', 'https'] }).allow(''), isPublic: Joi.boolean() }),
  experience: Joi.object({ role: Joi.string().trim().min(1).max(200).required(), organization: Joi.string().max(200).allow(''), type: Joi.string().max(100).allow(''), startDate: Joi.date().iso().allow(null), endDate: Joi.date().iso().allow(null), description: Joi.string().max(5000).allow(''), isPublic: Joi.boolean() }),
  internship: Joi.object({ role: Joi.string().trim().min(1).max(200).required(), organization: Joi.string().trim().min(1).max(200).required(), startDate: Joi.date().iso().allow(null), endDate: Joi.date().iso().allow(null), description: Joi.string().max(5000).allow(''), skills: Joi.array().items(Joi.string().max(100)).max(50), isPublic: Joi.boolean() }),
  fellowship: Joi.object({ name: Joi.string().trim().min(1).max(200).required(), organization: Joi.string().max(200).allow(''), startDate: Joi.date().iso().allow(null), endDate: Joi.date().iso().allow(null), description: Joi.string().max(5000).allow(''), documentUrl: Joi.string().uri({ scheme: ['http', 'https'] }).allow(''), isPublic: Joi.boolean() }),
  achievement: Joi.object({ title: Joi.string().trim().min(1).max(200).required(), type: Joi.string().max(100).allow(''), organization: Joi.string().max(200).allow(''), date: Joi.date().iso().allow(null), description: Joi.string().max(3000).allow(''), isPublic: Joi.boolean() }),
  'social-link': Joi.object({ platform: Joi.string().trim().min(1).max(100).required(), label: Joi.string().max(100).allow(''), url: Joi.string().uri({ scheme: ['http', 'https'] }).required(), isPublic: Joi.boolean() }),
  'career-preference': Joi.object({ jobTitle: Joi.string().max(150).allow(''), location: Joi.string().max(150).allow(''), employmentType: Joi.string().max(100).allow(''), remote: Joi.boolean(), isPublic: Joi.boolean() }),
};
const allowedTypes = Object.keys(schemas);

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
  const items = await PortfolioItem.find({ userId: req.user.id, type }).sort({ createdAt: -1 }).lean();
  return res.json({ items: items.map(({ _id, payload, isPublic, createdAt, updatedAt }) => ({ id: _id, ...payload, isPublic, createdAt, updatedAt })) });
}

async function create(req, res) {
  const { type } = req.params;
  const validated = checkedPayload(type, req.body.payload);
  if (validated.error) return res.status(400).json({ message: validated.error });
  const count = await PortfolioItem.countDocuments({ userId: req.user.id, type });
  if (count >= 500) return res.status(409).json({ message: 'This section reached its 500-item storage limit' });
  await moveToDraftAfterChange(req.user.id, 'Portfolio content was updated.');
  const item = await PortfolioItem.create({
    userId: req.user.id,
    type,
    payload: validated.value,
    isPublic: req.body.isPublic !== false && validated.value.isPublic !== false,
  });
  return res.status(201).json({ item: { id: item.id, ...item.payload, isPublic: item.isPublic } });
}

async function update(req, res) {
  const { type } = req.params;
  const validated = checkedPayload(type, req.body.payload);
  if (validated.error) return res.status(400).json({ message: validated.error });
  const item = await PortfolioItem.findOne({ _id: req.params.id, userId: req.user.id, type });
  if (!item) return res.status(404).json({ message: 'Portfolio item not found' });
  await moveToDraftAfterChange(req.user.id, 'Portfolio content was updated.');
  item.payload = validated.value;
  item.isPublic = req.body.isPublic !== false && validated.value.isPublic !== false;
  await item.save();
  return res.json({ item: { id: item.id, ...item.payload, isPublic: item.isPublic } });
}

async function remove(req, res) {
  const item = await PortfolioItem.findOne({ _id: req.params.id, userId: req.user.id, type: req.params.type });
  if (!item) return res.status(404).json({ message: 'Portfolio item not found' });
  await moveToDraftAfterChange(req.user.id, 'Portfolio content was updated.');
  await item.deleteOne();
  return res.json({ deleted: true });
}

module.exports = { create, listMine, remove, update };
