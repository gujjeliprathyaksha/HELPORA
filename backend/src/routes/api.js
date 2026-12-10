const express = require('express');
const rateLimit = require('express-rate-limit');
const { authenticate, requirePermission, requirePlatformOwner, requireRole } = require('../middleware/auth');
const authController = require('../controllers/authController');
const profileController = require('../controllers/profileController');
const academicRecordController = require('../controllers/academicRecordController');
const duplicateStudentController = require('../controllers/duplicateStudentController');
const itemController = require('../controllers/itemController');
const discoveryController = require('../controllers/discoveryController');
const adminController = require('../controllers/adminController');
const adminControlCenterController = require('../controllers/adminControlCenterController');
const portfolioSubmissionController = require('../controllers/portfolioSubmissionController');
const notificationController = require('../controllers/notificationController');
const passwordController = require('../controllers/passwordController');
const resumeController = require('../controllers/resumeController');
const resumeBuilderController = require('../controllers/resumeBuilderController');
const dashboardController = require('../controllers/dashboardController');
const portfolioTools = require('./portfolioTools');
const crmRouter = require('./crm');
const skillVerificationController = require('../controllers/skillVerificationController');
const portfolioAnalyticsController = require('../controllers/portfolioAnalyticsController');
const profileImageController = require('../controllers/profileImageController');
const resumeUpload = require('../middleware/resumeUpload');
const profileImageUpload = require('../middleware/profileImageUpload');
const intelligenceRouter = require('./intelligence');
const { schemas, validate } = require('../validators/schemas');
const asyncHandler = require('../utils/asyncHandler');
const onboardingController = require('../controllers/onboardingController');
const OnboardingQR = require('../models/OnboardingQR');
const aiRouter = require('./ai');

const router = express.Router();
const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 20, standardHeaders: true, legacyHeaders: false });
const recoveryLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 5, standardHeaders: true, legacyHeaders: false });
const profileImageLimiter = rateLimit({ windowMs: 60 * 60 * 1000, limit: 10, standardHeaders: true, legacyHeaders: false });
const publicPortfolioLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 100, standardHeaders: true, legacyHeaders: false });
const onboardingLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: true, legacyHeaders: false });

router.get('/health', (_req, res) => res.json({ status: 'ok', database: require('mongoose').connection.readyState === 1 ? 'connected' : 'disconnected' }));
router.post('/auth/register', loginLimiter, validate(schemas.register), asyncHandler(authController.register));
router.post('/auth/login', loginLimiter, validate(schemas.login), asyncHandler(authController.login));
router.post('/auth/logout', authenticate, asyncHandler(authController.logout));
router.get('/onboarding/:code', onboardingLimiter, asyncHandler(onboardingController.validateQR));
router.get('/students/me/qr', authenticate, requireRole('student'), asyncHandler(portfolioAnalyticsController.profileQr));
router.post('/auth/forgot-password', recoveryLimiter, validate(schemas.forgotPassword), asyncHandler(passwordController.requestReset));
router.post('/auth/reset-password', recoveryLimiter, validate(schemas.resetPassword), asyncHandler(passwordController.resetPassword));
router.get('/auth/me', authenticate, asyncHandler(authController.me));
router.get('/dashboard/overview', authenticate, asyncHandler(dashboardController.overview));
router.use('/portfolio-tools', portfolioTools);
router.use('/crm', crmRouter);
router.use('/intelligence', intelligenceRouter);
router.use('/ai', aiRouter);

router.get('/public/:slug', publicPortfolioLimiter, asyncHandler(profileController.getPublic));
router.get('/portfolio/:slug', publicPortfolioLimiter, asyncHandler(profileController.getPublic));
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
router.get('/profile/academic-record', requireRole('student'), asyncHandler(academicRecordController.getMine));
router.post('/profile/image', profileImageLimiter, profileImageUpload.single('image'), asyncHandler(profileImageController.upload));
router.post('/profile/submit', asyncHandler(portfolioSubmissionController.submit));
router.get('/profile/submissions', asyncHandler(portfolioSubmissionController.history));

router.get('/items/:type', authenticate, asyncHandler(itemController.listMine));
router.post('/items/:type', authenticate, validate(schemas.item), asyncHandler(itemController.create));
router.patch('/items/:type/:id', authenticate, validate(schemas.item), asyncHandler(itemController.update));
router.delete('/items/:type/:id', authenticate, asyncHandler(itemController.remove));

router.get('/notifications', authenticate, asyncHandler(notificationController.list));
router.patch('/notifications/:id/read', authenticate, asyncHandler(notificationController.markRead));
router.patch('/notifications/read-all', authenticate, asyncHandler(notificationController.markAllRead));
router.get('/resume', authenticate, asyncHandler(resumeController.getMine));
router.post('/resume', authenticate, resumeUpload.single('resume'), asyncHandler(resumeController.upload));
router.patch('/resume/visibility', authenticate, validate(schemas.resumeVisibility), asyncHandler(resumeController.setVisibility));
router.get('/resume/download', authenticate, asyncHandler(resumeController.downloadMine));
router.delete('/resume', authenticate, asyncHandler(resumeController.remove));
router.get('/resume/builder', authenticate, requireRole('student'), asyncHandler(resumeBuilderController.getBuilder));
router.put('/resume/builder', authenticate, requireRole('student'), validate(schemas.resumeBuilder), asyncHandler(resumeBuilderController.updateBuilder));
router.get('/resume/builder/versions', authenticate, requireRole('student'), asyncHandler(resumeBuilderController.listVersions));
router.post('/resume/builder/versions', authenticate, requireRole('student'), asyncHandler(resumeBuilderController.createVersion));
router.get('/resume/builder/versions/:id', authenticate, requireRole('student'), asyncHandler(resumeBuilderController.getVersion));

router.get('/admin/overview', authenticate, requirePermission('analytics:read'), asyncHandler(adminController.overview));
router.get('/admin/control/overview', authenticate, requirePermission('analytics:read'), asyncHandler(adminControlCenterController.overview));
router.get('/admin/control/users', authenticate, requirePermission('users:read'), asyncHandler(adminControlCenterController.listUsers));
router.get('/admin/control/users/:id', authenticate, requirePermission('users:read'), asyncHandler(adminControlCenterController.getUser));
router.patch('/admin/control/users/:id/status', authenticate, requirePermission('users:manage'), asyncHandler(adminControlCenterController.setUserStatus));
router.get('/admin/control/login-activity', authenticate, requirePermission('audit:read'), asyncHandler(adminControlCenterController.listLoginActivity));
router.get('/admin/control/sessions', authenticate, requirePermission('audit:read'), asyncHandler(adminControlCenterController.listSessions));
router.delete('/admin/control/sessions/:id', authenticate, requirePermission('users:manage'), asyncHandler(adminControlCenterController.revokeSession));
router.get('/admin/control/security', authenticate, requirePermission('audit:read'), asyncHandler(adminControlCenterController.securitySummary));
router.get('/admin/control/analytics', authenticate, requirePermission('analytics:read'), asyncHandler(adminControlCenterController.analytics));
router.get('/admin/control/notifications', authenticate, requirePermission('audit:read'), asyncHandler(adminControlCenterController.listNotifications));
router.get('/admin/control/notifications/stream', authenticate, requirePermission('audit:read'), asyncHandler(adminControlCenterController.notificationStream));
router.get('/admin/control/notification-preferences', authenticate, requirePermission('audit:read'), asyncHandler(adminControlCenterController.getNotificationPreferences));
router.put('/admin/control/notification-preferences', authenticate, requirePermission('audit:read'), asyncHandler(adminControlCenterController.updateNotificationPreferences));
router.get('/admin/control/audit-logs', authenticate, requirePermission('audit:read'), asyncHandler(adminControlCenterController.auditLogs));
router.get('/admin/activity', authenticate, requirePermission('audit:read'), asyncHandler(adminController.activityLogs));
router.get('/admin/users', authenticate, requirePermission('users:read'), asyncHandler(adminController.listUsers));
router.post('/admin/users', authenticate, requirePermission('users:manage'), validate(schemas.adminStudent), asyncHandler(adminController.createStudent));
router.get('/admin/duplicate-students', authenticate, requirePermission('users:read'), asyncHandler(duplicateStudentController.listPending));
router.patch('/admin/duplicate-students/:id', authenticate, requirePermission('users:manage'), validate(schemas.duplicateReview), asyncHandler(duplicateStudentController.review));
router.get('/admin/users/:id/qr', authenticate, requirePermission('users:read'), asyncHandler(portfolioAnalyticsController.adminProfileQr));
router.post('/admin/users/:id/qr/regenerate', authenticate, requirePermission('users:manage'), asyncHandler(portfolioAnalyticsController.adminRegenerateQr));
router.post('/admin/onboarding-qr', authenticate, requirePermission('users:manage', 'platform:manage'), asyncHandler(onboardingController.createQR));
router.get('/admin/onboarding-qr', authenticate, requirePermission('users:read', 'platform:manage'), asyncHandler(onboardingController.listQR));
router.patch('/admin/onboarding-qr/:id', authenticate, requirePermission('users:manage', 'platform:manage'), asyncHandler(onboardingController.toggleQR));
router.delete('/admin/onboarding-qr/:id', authenticate, requirePermission('users:manage', 'platform:manage'), asyncHandler(onboardingController.deleteQR));
router.get('/admin/users/:id', authenticate, requirePermission('users:read'), asyncHandler(adminController.getStudent));
router.patch('/admin/users/:id/status', authenticate, requirePermission('users:manage'), validate(schemas.userStatus), asyncHandler(adminController.setUserStatus));
router.put('/admin/users/:id/academic-record', authenticate, requirePermission('users:manage'), validate(schemas.academicRecord), asyncHandler(academicRecordController.assign));
router.get('/admin/submissions', authenticate, requirePermission('portfolio:review'), asyncHandler(portfolioSubmissionController.listPending));
router.patch('/admin/submissions/:id/review', authenticate, requirePermission('portfolio:review'), validate(schemas.submissionReview), asyncHandler(portfolioSubmissionController.review));
router.get('/admin/skill-verifications', authenticate, requirePermission('portfolio:review'), asyncHandler(skillVerificationController.listPending));
router.patch('/admin/skill-verifications/:id', authenticate, requirePermission('portfolio:review'), validate(schemas.skillVerificationReview), asyncHandler(skillVerificationController.review));
router.get('/admin/config', authenticate, requirePermission('platform:manage'), asyncHandler(adminController.getConfig));
router.put('/admin/config', authenticate, requirePermission('platform:manage'), asyncHandler(adminController.updateConfig));
router.get('/admin/admins', authenticate, requirePlatformOwner, asyncHandler(adminController.listAdmins));
router.post('/admin/admins', authenticate, requirePlatformOwner, asyncHandler(adminController.createAdmin));
router.patch('/admin/admins/:id/permissions', authenticate, requirePlatformOwner, asyncHandler(adminController.updateAdminPermissions));

module.exports = router;
