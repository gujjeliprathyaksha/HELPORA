const Joi = require('joi');

const statuses = ['new', 'reviewed', 'contacted', 'interview', 'in_progress', 'completed', 'archived'];
const priorities = ['low', 'normal', 'high'];

const contactSubmission = Joi.object({
  name: Joi.string().trim().min(2).max(120).required(),
  email: Joi.string().trim().email().max(254).required(),
  message: Joi.string().trim().min(10).max(10000).required(),
});

const messageList = Joi.object({
  q: Joi.string().trim().max(100).allow(''),
  status: Joi.string().valid('all', ...statuses).default('all'),
  priority: Joi.string().valid('all', ...priorities).default('all'),
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(20),
  sortBy: Joi.string().valid('createdAt', 'priority', 'followUpAt').default('createdAt'),
  sortOrder: Joi.string().valid('asc', 'desc').default('desc'),
});

const messageUpdate = Joi.object({
  status: Joi.string().valid(...statuses),
  priority: Joi.string().valid(...priorities),
  privateNotes: Joi.string().trim().max(5000).allow(''),
  followUpAt: Joi.date().iso().allow(null),
}).min(1);

module.exports = { contactSubmission, messageList, messageUpdate };
