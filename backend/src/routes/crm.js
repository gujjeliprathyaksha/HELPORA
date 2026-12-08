const express = require('express');
const rateLimit = require('express-rate-limit');
const { authenticate, requireRole } = require('../middleware/auth');
const { validate } = require('../validators/schemas');
const crmSchemas = require('../validators/crmSchemas');
const crmController = require('../controllers/crmController');
const asyncHandler = require('../utils/asyncHandler');

const router = express.Router();
const contactLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
});

router.post('/contact/:slug', contactLimiter, validate(crmSchemas.contactSubmission), asyncHandler(crmController.submitContact));
router.get('/messages', authenticate, requireRole('student'), validate(crmSchemas.messageList, 'query'), asyncHandler(crmController.listMessages));
router.patch('/messages/:id', authenticate, requireRole('student'), validate(crmSchemas.messageUpdate), asyncHandler(crmController.updateMessage));

module.exports = router;
