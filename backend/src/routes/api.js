const express = require('express');
const rateLimit = require('express-rate-limit');
const { authenticate, requireRole } = require('../middleware/auth');
const authController = require('../controllers/authController');
const profileController = require('../controllers/profileController');
const itemController = require('../controllers/itemController');
const discoveryController = require('../controllers/discoveryController');
const adminController = require('../controllers/adminController');
const portfolioSubmissionController = require('../controllers/portfolioSubmissionController');
const notificationController = require('../controllers/notificationController');
const passwordController = require('../controllers/passwordController');
const resumeController = require('../controllers/resumeController');
const resumeUpload = require('../middleware/resumeUpload');
const { schemas, validate } = require('../validators/schemas');
const asyncHandler = require('../utils/asyncHandler');

const router = express.Router();
const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 20, standardHeaders: true, legacyHeaders: false });
const recoveryLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 5, standardHeaders: true, legacyHeaders: false });

router.get('/health', (_req, res) => res.json({ status: 'ok', database: require('mongoose').connection.readyState === 1 ? 'connected' : 'disconnected' }));
router.post('/auth/register', loginLimiter, validate(schemas.register), asyncHandler(authController.register));
router.post('/auth/login', loginLimiter, validate(schemas.login), asyncHandler(authController.login));
router.post('/auth/forgot-password', recoveryLimiter, validate(schemas.forgotPassword), asyncHandler(passwordController.requestReset));
router.post('/auth/reset-password', recoveryLimiter, validate(schemas.resetPassword), asyncHandler(passwordController.resetPassword));
router.get('/auth/me', authenticate, asyncHandler(authController.me));

router.get('/public/:slug', asyncHandler(profileController.getPublic));
router.get('/portfolio/:slug', asyncHandler(profileController.getPublic));
router.get('/public/:slug/resume', asyncHandler(resumeController.downloadPublic));
router.get('/discovery', validate(schemas.discovery, 'query'), asyncHandler(discoveryController.search));
router.get('/config/public', asyncHandler(async (_req, res) => {
  const PlatformConfig = require('../models/PlatformConfig');
  const config = await PlatformConfig.findOne({ key: 'platform' }) || new PlatformConfig();
  return res.json({
    categories: config.categories || {},
    sections: config.sections || [],
    featureFlags: Object.fromEntries(config.featureFlags || []),
    announcements: config.announcements || [],
  });
}));

router.use('/profile', authenticate);
router.get('/profile', asyncHandler(profileController.getMine));
router.patch('/profile', validate(schemas.profile), asyncHandler(profileController.updateMine));
router.post('/profile/submit', asyncHandler(portfolioSubmissionController.submit));
router.get('/profile/submissions', asyncHandler(portfolioSubmissionController.history));

router.get('/items/:type', authenticate, asyncHandler(itemController.listMine));
router.post('/items/:type', authenticate, validate(schemas.item), asyncHandler(itemController.create));
router.patch('/items/:type/:id', authenticate, validate(schemas.item), asyncHandler(itemController.update));
router.delete('/items/:type/:id', authenticate, asyncHandler(itemController.remove));

router.get('/notifications', authenticate, asyncHandler(notificationController.list));
router.patch('/notifications/:id/read', authenticate, asyncHandler(notificationController.markRead));
router.get('/resume', authenticate, asyncHandler(resumeController.getMine));
router.post('/resume', authenticate, resumeUpload.single('resume'), asyncHandler(resumeController.upload));
router.patch('/resume/visibility', authenticate, validate(schemas.resumeVisibility), asyncHandler(resumeController.setVisibility));
router.get('/resume/download', authenticate, asyncHandler(resumeController.downloadMine));
router.delete('/resume', authenticate, asyncHandler(resumeController.remove));

router.get('/admin/overview', authenticate, requireRole('admin'), asyncHandler(adminController.overview));
router.get('/admin/users', authenticate, requireRole('admin'), asyncHandler(adminController.listUsers));
router.get('/admin/users/:id', authenticate, requireRole('admin'), asyncHandler(adminController.getStudent));
router.patch('/admin/users/:id/status', authenticate, requireRole('admin'), validate(schemas.userStatus), asyncHandler(adminController.setUserStatus));
router.get('/admin/submissions', authenticate, requireRole('admin'), asyncHandler(portfolioSubmissionController.listPending));
router.patch('/admin/submissions/:id/review', authenticate, requireRole('admin'), validate(schemas.submissionReview), asyncHandler(portfolioSubmissionController.review));
router.get('/admin/config', authenticate, requireRole('admin'), asyncHandler(adminController.getConfig));
router.put('/admin/config', authenticate, requireRole('admin'), asyncHandler(adminController.updateConfig));

module.exports = router;
