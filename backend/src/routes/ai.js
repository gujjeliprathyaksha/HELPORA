const express = require('express');
const rateLimit = require('express-rate-limit');
const { authenticate } = require('../middleware/auth');
const asyncHandler = require('../utils/asyncHandler');
const { validate, schemas } = require('../validators/schemas');
const controller = require('../controllers/aiWriterController');

const router = express.Router();
const configuredLimit = process.env.AI_WRITING_RATE_LIMIT_PER_MINUTE
  || process.env.AI_CHAT_RATE_LIMIT_PER_MINUTE;
const perMinuteLimit = configuredLimit === undefined || configuredLimit === ''
  ? 10
  : Number(configuredLimit);

if (!Number.isSafeInteger(perMinuteLimit) || perMinuteLimit < 1 || perMinuteLimit > 100) {
  throw new Error('AI_WRITING_RATE_LIMIT_PER_MINUTE must be an integer between 1 and 100');
}

const userMessageLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: perMinuteLimit,
  keyGenerator: (req) => String(req.user.id),
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req, res) => res.status(429).json({ message: 'Too many AI writing requests. Please wait a minute and try again.' }),
});

router.use(authenticate);
router.get('/status', asyncHandler(controller.getStatus));
router.post('/write', userMessageLimiter, validate(schemas.aiWriter), asyncHandler(controller.writeDraft));

module.exports = router;
