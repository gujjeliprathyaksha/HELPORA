const express = require('express');
const rateLimit = require('express-rate-limit');
const { authenticate, requirePermission, requireRole } = require('../middleware/auth');
const authController = require('../controllers/authController');
const profileController = require('../controllers/profileController');
const itemController = require('../controllers/itemController');
const discoveryController = require('../controllers/discoveryController');
const adminController = require('../controllers/adminController');
const portfolioSubmissionController = require('../controllers/portfolioSubmissionController');
const notificationController = require('../controllers/notificationController');
const passwordController = require('../controllers/passwordController');
const resumeController = require('../controllers/resumeController');
const dashboardController = require('../controllers/dashboardController');
const portfolioTools = require('./portfolioTools');
const crmRouter = require('./crm');
const skillVerificationController = require('../controllers/skillVerificationController');
const profileImageController = require('../controllers/profileImageController');
const resumeUpload = require('../middleware/resumeUpload');
const profileImageUpload = require('../middleware/profileImageUpload');
const { schemas, validate } = require('../validators/schemas');
const asyncHandler = require('../utils/asyncHandler');

const router = express.Router();
const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 20, standardHeaders: true, legacyHeaders: false });
const recoveryLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 5, standardHeaders: true, legacyHeaders: false });
const profileImageLimiter = rateLimit({ windowMs: 60 * 60 * 1000, limit: 10, standardHeaders: true, legacyHeaders: false });

router.get('/health', (_req, res) => res.json({ status: 'ok', database: require('mongoose').connection.readyState === 1 ? 'connected' : 'disconnected' }));
router.post('/auth/register', loginLimiter, validate(schemas.register), asyncHandler(authController.register));
router.post('/auth/login', loginLimiter, validate(schemas.login), asyncHandler(authController.login));
router.post('/auth/forgot-password', recoveryLimiter, validate(schemas.forgotPassword), asyncHandler(passwordController.requestReset));
router.post('/auth/reset-password', recoveryLimiter, validate(schemas.resetPassword), asyncHandler(passwordController.resetPassword));
router.get('/auth/me', authenticate, asyncHandler(authController.me));
router.get('/dashboard/overview', authenticate, asyncHandler(dashboardController.overview));
router.use('/portfolio-tools', portfolioTools);
router.use('/crm', crmRouter);

router.get('/public/:slug', asyncHandler(profileController.getPublic));
router.get('/portfolio/:slug', asyncHandler(profileController.getPublic));
router.get('/public/:slug/business-card.vcf', asyncHandler(profileController.downloadBusinessCard));
router.get('/public/:slug/resume', asyncHandler(resumeController.downloadPublic));
router.get('/media/profile/:filename', asyncHandler(profileImageController.getPublicImage));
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
router.post('/profile/image', profileImageLimiter, profileImageUpload.single('image'), asyncHandler(profileImageController.upload));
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

router.get('/admin/overview', authenticate, requirePermission('analytics:read'), asyncHandler(adminController.overview));
router.get('/admin/activity', authenticate, requirePermission('audit:read'), asyncHandler(adminController.activityLogs));
router.get('/admin/users', authenticate, requirePermission('users:read'), asyncHandler(adminController.listUsers));
router.get('/admin/users/:id', authenticate, requirePermission('users:read'), asyncHandler(adminController.getStudent));
router.patch('/admin/users/:id/status', authenticate, requirePermission('users:manage'), validate(schemas.userStatus), asyncHandler(adminController.setUserStatus));
router.get('/admin/submissions', authenticate, requirePermission('portfolio:review'), asyncHandler(portfolioSubmissionController.listPending));
router.patch('/admin/submissions/:id/review', authenticate, requirePermission('portfolio:review'), validate(schemas.submissionReview), asyncHandler(portfolioSubmissionController.review));
router.get('/admin/skill-verifications', authenticate, requirePermission('portfolio:review'), asyncHandler(skillVerificationController.listPending));
router.patch('/admin/skill-verifications/:id', authenticate, requirePermission('portfolio:review'), validate(schemas.skillVerificationReview), asyncHandler(skillVerificationController.review));
router.get('/admin/config', authenticate, requirePermission('platform:manage'), asyncHandler(adminController.getConfig));
router.put('/admin/config', authenticate, requirePermission('platform:manage'), asyncHandler(adminController.updateConfig));
router.get('/admin/admins', authenticate, requireRole('owner'), asyncHandler(adminController.listAdmins));
router.post('/admin/admins', authenticate, requireRole('owner'), asyncHandler(adminController.createAdmin));
router.patch('/admin/admins/:id/permissions', authenticate, requireRole('owner'), asyncHandler(adminController.updateAdminPermissions));

module.exports = router;
