const express = require('express');
const { authenticate, requirePermission, requireRole } = require('../middleware/auth');
const career = require('../controllers/careerIntelligenceController');
const intelligence = require('../controllers/studentIntelligenceController');
const team = require('../controllers/teamProjectController');
const analytics = require('../controllers/portfolioAnalyticsController');
const assessments = require('../controllers/assessmentController');
const { schemas, validate } = require('../validators/schemas');
const asyncHandler = require('../utils/asyncHandler');

const router = express.Router();

router.get('/opportunities', (req, res, next) => {
  if (req.get('authorization')) return authenticate(req, res, next);
  return next();
}, career.list);
router.get('/opportunities/recommended', authenticate, career.recommendations);
router.get('/opportunities/applications/mine', authenticate, career.applications);
router.get('/opportunities/:id', career.detail);
router.post('/opportunities/:id/bookmark', authenticate, career.bookmark);
router.delete('/opportunities/:id/bookmark', authenticate, career.unbookmark);
router.post('/opportunities/:id/apply', authenticate, career.apply);
router.patch('/applications/:applicationId/status', authenticate, career.updateApplicationStatus);

router.get('/admin/opportunities', authenticate, requirePermission('content:manage', 'platform:manage'), career.adminList);
router.post('/admin/opportunities', authenticate, requirePermission('content:manage', 'platform:manage'), career.create);
router.patch('/admin/opportunities/:id', authenticate, requirePermission('content:manage', 'platform:manage'), career.update);
router.delete('/admin/opportunities/:id', authenticate, requirePermission('content:manage', 'platform:manage'), career.remove);
router.get('/admin/opportunities/stats', authenticate, requirePermission('analytics:read', 'platform:manage'), career.adminStats);

router.post('/leaderboard/sync', authenticate, intelligence.syncLeaderboard);
router.get('/leaderboard', (req, res, next) => {
  if (req.get('authorization')) return authenticate(req, res, next);
  return next();
}, intelligence.leaderboard);
router.get('/leaderboard/history', authenticate, intelligence.leaderboardHistory);
router.patch('/leaderboard/privacy', authenticate, intelligence.updateLeaderboardPrivacy);
router.get('/admin/leaderboard', authenticate, requirePermission('analytics:read', 'platform:manage'), intelligence.adminLeaderboard);
router.post('/admin/leaderboard/adjust', authenticate, requirePermission('platform:manage'), intelligence.adminAdjust);

router.post('/verification', authenticate, intelligence.submitVerification);
router.get('/verification/mine', authenticate, intelligence.verificationMine);
router.get('/admin/verifications', authenticate, requirePermission('portfolio:review'), intelligence.adminVerifications);
router.patch('/admin/verifications/:id', authenticate, requirePermission('portfolio:review'), intelligence.reviewVerification);

router.post('/certificates/:certificateId/reports', (req, res, next) => {
  if (req.get('authorization')) return authenticate(req, res, next);
  return next();
}, intelligence.reportCertificate);
router.get('/admin/certificate-reports', authenticate, requirePermission('portfolio:review'), intelligence.adminCertificateReports);
router.patch('/admin/certificate-reports/:id', authenticate, requirePermission('portfolio:review'), intelligence.reviewCertificateReport);

router.get('/team-projects', authenticate, team.listMine);
router.post('/team-projects', authenticate, team.create);
router.get('/team-projects/invitations/mine', authenticate, team.invitations);
router.get('/team-projects/:id', authenticate, team.getMine);
router.patch('/team-projects/:id', authenticate, team.update);
router.delete('/team-projects/:id', authenticate, team.remove);
router.post('/team-projects/:id/invitations', authenticate, team.invite);
router.patch('/team-projects/:projectId/invitations/:invitationId', authenticate, team.respondInvitation);
router.patch('/team-projects/:id/members/:memberId', authenticate, team.changeMemberRole);
router.delete('/team-projects/:id/members/:memberId', authenticate, team.removeMember);
router.get('/public/team-projects/:id', team.publicProject);

router.get('/assessments', authenticate, requireRole('student'), asyncHandler(assessments.listStudentAssessments));
router.get('/assessments/attempts/mine', authenticate, requireRole('student'), asyncHandler(assessments.listStudentAttempts));
router.post('/assessments/:id/start', authenticate, requireRole('student'), asyncHandler(assessments.startAttempt));
router.get('/assessments/attempts/:id', authenticate, requireRole('student'), asyncHandler(assessments.getAttempt));
router.patch('/assessments/attempts/:id/answer', authenticate, requireRole('student'), validate(schemas.assessmentAnswer), asyncHandler(assessments.saveAnswer));
router.post('/assessments/attempts/:id/submit', authenticate, requireRole('student'), asyncHandler(assessments.finishAttempt));
router.get('/admin/assessments', authenticate, requirePermission('content:manage'), asyncHandler(assessments.adminList));
router.post('/admin/assessments', authenticate, requirePermission('content:manage'), validate(schemas.assessment), asyncHandler(assessments.adminCreate));
router.put('/admin/assessments/:id', authenticate, requirePermission('content:manage'), validate(schemas.assessment), asyncHandler(assessments.adminUpdate));
router.get('/admin/assessments/:id/results', authenticate, requirePermission('analytics:read', 'content:manage'), asyncHandler(assessments.adminResults));

router.post('/public/:slug/analytics/event', analytics.recordPublic);
router.get('/portfolio/analytics/mine', authenticate, analytics.mine);
router.get('/profile/qr', authenticate, requireRole('student'), analytics.profileQr);
router.post('/profile/qr/regenerate', authenticate, requireRole('student'), analytics.regenerateQr);
router.get('/admin/analytics', authenticate, requirePermission('analytics:read'), analytics.adminOverview);

module.exports = router;
