const express = require('express');
const Joi = require('joi');
const rateLimit = require('express-rate-limit');
const { authenticate, requireRole } = require('../middleware/auth');
const asyncHandler = require('../utils/asyncHandler');
const controller = require('../controllers/portfolioToolsController');

const router = express.Router();
const journeyLimiter = rateLimit({ windowMs: 60 * 1000, limit: 30, standardHeaders: true, legacyHeaders: false });
const eventSchema = Joi.object({
  eventType: Joi.string().valid('page', 'section', 'project', 'resume').required(),
  sessionId: Joi.string().guid({ version: ['uuidv4', 'uuidv5'] }).required(),
  target: Joi.string().trim().max(100).allow('').default(''),
});

router.post('/public/:slug/journey', journeyLimiter, (req, res, next) => {
  const { error, value } = eventSchema.validate(req.body, { abortEarly: false, stripUnknown: true });
  if (error) return res.status(400).json({ message: error.details.map((item) => item.message).join('; ') });
  req.body = value;
  return next();
}, asyncHandler(controller.recordJourneyEvent));

router.use(authenticate, requireRole('student'));
router.get('/preview', asyncHandler(controller.preview));
router.get('/health', asyncHandler(controller.health));
router.get('/journey', asyncHandler(controller.journey));
router.post('/uptime/check', asyncHandler(controller.checkUptime));
router.get('/uptime/history', asyncHandler(controller.uptimeHistory));

module.exports = router;
