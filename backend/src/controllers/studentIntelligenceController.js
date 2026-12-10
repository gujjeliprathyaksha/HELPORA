const mongoose = require('mongoose');
const StudentProfile = require('../models/StudentProfile');
const PortfolioItem = require('../models/PortfolioItem');
const PointTransaction = require('../models/LeaderboardPointTransaction');
const StudentVerification = require('../models/StudentVerification');
const CertificateReport = require('../models/CertificateReport');
const Notification = require('../models/Notification');
const AuditLog = require('../models/AuditLog');
const User = require('../models/User');
const { workspaceFields, workspaceOwnerFilter } = require('../utils/workspace');

function monthKey(date = new Date()) {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
}

async function awardUnique({ studentId, workspaceId, points, reason, sourceType, sourceId, awardedBy = null, adjustment = false }) {
  try {
    return await PointTransaction.create({
      studentId,
      ...(workspaceId ? { workspaceId } : {}),
      points,
      reason,
      sourceType,
      sourceId: String(sourceId),
      awardedBy,
      adjustment,
      month: monthKey(),
    });
  } catch (error) {
    if (error.code === 11000) return null;
    throw error;
  }
}

async function syncLeaderboard(req, res) {
  const ownerFilter = workspaceOwnerFilter(req.user);
  const tenantFields = workspaceFields(req.user);
  const profile = await StudentProfile.findOne(ownerFilter);
  if (!profile) return res.status(404).json({ message: 'Student profile not found' });

  const items = await PortfolioItem.find(ownerFilter).lean();
  const awards = [];
  const completed = [profile.headline, profile.about, profile.college, profile.degree, profile.department, profile.graduationYear]
    .filter(Boolean).length === 6;
  if (completed) {
    awards.push(await awardUnique({
      studentId: req.user.id, points: 10, reason: 'Complete student profile',
      workspaceId: req.user.workspaceId,
      sourceType: 'profile', sourceId: `${profile.id}:completed`,
    }));
  }
  for (const item of items) {
    if (item.type === 'project' && item.payload.title && item.payload.description) {
      awards.push(await awardUnique({
        studentId: req.user.id, points: 20, reason: 'Completed project',
        workspaceId: req.user.workspaceId,
        sourceType: 'project', sourceId: item.id,
      }));
    }
    if (item.type === 'certification' && ['verified', 'approved'].includes(String(item.payload.verificationStatus || '').toLowerCase())) {
      awards.push(await awardUnique({
        studentId: req.user.id, points: 15, reason: 'Verified certificate',
        workspaceId: req.user.workspaceId,
        sourceType: 'certificate', sourceId: item.id,
      }));
    }
    if (item.type === 'achievement' && profile.approvedAt && item.isPublic) {
      awards.push(await awardUnique({
        studentId: req.user.id, points: 15, reason: 'Approved achievement',
        workspaceId: req.user.workspaceId,
        sourceType: 'achievement', sourceId: item.id,
      }));
    }
    if (item.type === 'learning' && Number(item.payload.progress) >= 100) {
      awards.push(await awardUnique({
        studentId: req.user.id, points: 10, reason: 'Completed learning milestone',
        workspaceId: req.user.workspaceId,
        sourceType: 'learning', sourceId: item.id,
      }));
    }
    if (item.type === 'skill' && Number(item.payload.level) >= 80) {
      awards.push(await awardUnique({
        studentId: req.user.id, points: 10, reason: 'Completed skill milestone',
        workspaceId: req.user.workspaceId,
        sourceType: 'skill', sourceId: item.id,
      }));
    }
  }
  return res.json({ awarded: awards.filter(Boolean).length, transactionsCreated: awards.filter(Boolean).length });
}

async function leaderboard(req, res) {
  const period = req.query.period === 'monthly' ? 'monthly' : 'all';
  const month = monthKey();
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));
  const q = String(req.query.q || '').trim();
  const match = period === 'monthly' ? { month } : {};
  const rows = await PointTransaction.aggregate([
    { $match: match },
    { $group: { _id: '$studentId', points: { $sum: '$points' } } },
    { $sort: { points: -1 } },
  ]);
  const studentIds = rows.map((row) => row._id);
  const [users, profiles] = await Promise.all([
    User.find({ _id: { $in: studentIds }, isActive: true }).select('name').lean(),
    StudentProfile.find({ userId: { $in: studentIds }, leaderboardParticipate: { $ne: false } })
      .select('userId department college brandKit')
      .lean(),
  ]);
  const userMap = new Map(users.map((user) => [String(user._id), user]));
  const profileMap = new Map(profiles.map((profile) => [String(profile.userId), profile]));
  let ranked = rows
    .map((row, index) => ({
      rank: index + 1,
      studentId: row._id,
      name: userMap.get(String(row._id))?.name || 'Student',
      points: row.points,
      department: profileMap.get(String(row._id))?.department || '',
      college: profileMap.get(String(row._id))?.college || '',
      profileImageUrl: profileMap.get(String(row._id))?.brandKit?.profileImageUrl || '',
    }))
    .filter((row) => profileMap.has(String(row.studentId)))
    .filter((row) => {
      if (!q) return true;
      return `${row.name} ${row.department} ${row.college}`.toLowerCase().includes(q.toLowerCase());
    });
  ranked = ranked.map((row, index) => ({ ...row, rank: index + 1 }));
  const total = ranked.length;
  const items = ranked.slice((page - 1) * limit, page * limit);
  const current = ranked.find((row) => String(row.studentId) === req.user?.id);
  return res.json({
    items,
    total,
    page,
    limit,
    pages: Math.ceil(total / limit),
    currentStudentRank: current?.rank || null,
  });
}

async function leaderboardHistory(req, res) {
  const transactions = await PointTransaction.find(workspaceOwnerFilter(req.user, 'studentId'))
    .sort({ createdAt: -1 })
    .limit(100)
    .lean();
  return res.json({ transactions });
}

async function updateLeaderboardPrivacy(req, res) {
  const profile = await StudentProfile.findOneAndUpdate(
    workspaceOwnerFilter(req.user),
    { $set: { leaderboardParticipate: Boolean(req.body.participate) } },
    { new: true, upsert: false },
  );
  if (!profile) return res.status(404).json({ message: 'Student profile not found' });
  return res.json({ participate: profile.leaderboardParticipate !== false });
}

async function adminAdjust(req, res) {
  const points = Number(req.body.points);
  const studentId = req.body.studentId;
  const reason = String(req.body.reason || '').trim();
  if (!mongoose.isValidObjectId(studentId)) return res.status(400).json({ message: 'Valid studentId is required' });
  if (!Number.isInteger(points) || points === 0 || Math.abs(points) > 1000) {
    return res.status(400).json({ message: 'Points must be a non-zero integer between -1000 and 1000' });
  }
  if (reason.length < 3) return res.status(400).json({ message: 'Adjustment reason is required' });
  const student = await User.findOne({ _id: studentId, role: 'student', isActive: true }).select('workspaceId');
  if (!student) return res.status(404).json({ message: 'Active student not found' });
  const transaction = await awardUnique({
    studentId,
    workspaceId: student.workspaceId,
    points,
    reason,
    sourceType: 'admin-adjustment',
    sourceId: `${req.user.id}:${Date.now()}`,
    awardedBy: req.user.id,
    adjustment: true,
  });
  await AuditLog.create({
    actorId: req.user.id,
    action: 'leaderboard_adjustment',
    targetId: studentId,
    details: { points, reason },
  });
  return res.json({ transaction });
}

async function adminLeaderboard(req, res) {
  const period = req.query.period === 'monthly' ? 'monthly' : 'all';
  const match = period === 'monthly' ? { month: monthKey() } : {};
  const rows = await PointTransaction.aggregate([
    { $match: match },
    { $group: { _id: '$studentId', points: { $sum: '$points' }, transactions: { $sum: 1 } } },
    { $sort: { points: -1 } },
    { $limit: 200 },
  ]);
  const users = await User.find({ _id: { $in: rows.map((row) => row._id) } }).select('name email isActive').lean();
  const userMap = new Map(users.map((user) => [String(user._id), user]));
  return res.json({
    items: rows.map((row, index) => ({
      rank: index + 1,
      studentId: row._id,
      name: userMap.get(String(row._id))?.name || 'Student',
      email: userMap.get(String(row._id))?.email || '',
      points: row.points,
      transactions: row.transactions,
      isActive: userMap.get(String(row._id))?.isActive !== false,
    })),
  });
}

async function submitVerification(req, res) {
  const tenantFields = workspaceFields(req.user);
  const institution = String(req.body.institution || '').trim();
  const studentIdNumber = String(req.body.studentIdNumber || '').trim();
  const department = String(req.body.department || '').trim();
  if (institution.length < 2 || studentIdNumber.length < 2) {
    return res.status(400).json({ message: 'Institution and student identity number are required' });
  }
  let verification = await StudentVerification.findOne(workspaceOwnerFilter(req.user, 'studentId'));
  if (!verification) verification = new StudentVerification({ studentId: req.user.id, ...tenantFields });
  verification.institution = institution;
  verification.studentIdNumber = studentIdNumber;
  verification.department = department;
  verification.status = 'pending';
  verification.feedback = '';
  verification.reviewerId = null;
  verification.reviewedAt = null;
  verification.history.push({ status: 'pending', changedBy: req.user.id, changedAt: new Date(), note: 'Verification submitted' });
  await verification.save();
  await Notification.insertMany([{
    userId: req.user.id,
    ...tenantFields,
    relatedId: verification.id,
    recipientRole: 'student',
    type: 'verification_submitted',
    title: 'Verification submitted',
    message: 'Your student verification request is awaiting review.',
    link: '/dashboard/verification',
  }, {
    relatedId: verification.id,
    recipientRole: 'admin',
    type: 'verification_requested',
    title: 'New student verification',
    message: `${req.user.name} submitted a student verification request.`,
    link: '/admin',
  }]);
  return res.status(201).json({ verification });
}

async function verificationMine(req, res) {
  const verification = await StudentVerification.findOne(workspaceOwnerFilter(req.user, 'studentId')).lean();
  return res.json({ verification });
}

async function adminVerifications(req, res) {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));
  const filter = req.query.status ? { status: req.query.status } : { status: { $ne: 'not_submitted' } };
  const [items, total] = await Promise.all([
    StudentVerification.find(filter)
      .populate('studentId', 'name email')
      .sort({ updatedAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    StudentVerification.countDocuments(filter),
  ]);
  return res.json({ items, page, limit, total, pages: Math.ceil(total / limit) });
}

async function reviewVerification(req, res) {
  const allowed = ['under_review', 'verified', 'rejected', 'resubmission_required'];
  if (!allowed.includes(req.body.status)) return res.status(400).json({ message: 'Invalid verification status' });
  const verification = await StudentVerification.findById(req.params.id);
  if (!verification) return res.status(404).json({ message: 'Verification request not found' });
  verification.status = req.body.status;
  verification.feedback = String(req.body.feedback || '').trim().slice(0, 3000);
  verification.internalNotes = String(req.body.internalNotes || '').trim().slice(0, 5000);
  verification.reviewerId = req.user.id;
  verification.reviewedAt = new Date();
  verification.history.push({
    status: req.body.status,
    changedBy: req.user.id,
    changedAt: new Date(),
    note: verification.feedback,
  });
  await verification.save();
  await Promise.all([
    Notification.create({
      userId: verification.studentId,
      ...(verification.workspaceId ? { workspaceId: verification.workspaceId } : {}),
      relatedId: verification.id,
      recipientRole: 'student',
      type: 'verification_status',
      title: req.body.status === 'verified' ? 'Student verified' : 'Verification status updated',
      message: verification.feedback || `Your verification status is now ${req.body.status.replace(/_/g, ' ')}.`,
      link: '/dashboard/verification',
    }),
    AuditLog.create({
      actorId: req.user.id,
      action: 'student_verification_review',
      targetId: verification.studentId,
      details: { verificationId: verification.id, status: req.body.status },
    }),
  ]);
  return res.json({ verification });
}

async function reportCertificate(req, res) {
  const reason = String(req.body.reason || '').trim();
  if (reason.length < 10) return res.status(400).json({ message: 'A detailed report reason is required' });
  const certificate = await PortfolioItem.findOne({ _id: req.params.certificateId, type: 'certification' });
  if (!certificate) return res.status(404).json({ message: 'Certificate not found' });
  const profile = await StudentProfile.findOne({ userId: certificate.userId });
  if (!profile) return res.status(404).json({ message: 'Student portfolio not found' });
  const evidenceUrls = Array.isArray(req.body.evidenceUrls)
    ? req.body.evidenceUrls.filter((url) => /^https?:\/\//i.test(url)).slice(0, 10)
    : [];
  try {
    const report = await CertificateReport.create({
      certificateId: certificate.id,
      ...(certificate.workspaceId ? { workspaceId: certificate.workspaceId } : {}),
      reportedProfileId: profile.id,
      reporterId: req.user?.id || null,
      reason,
      evidenceUrls,
    });
    await Notification.insertMany([{
      recipientRole: 'admin',
      relatedId: report.id,
      type: 'certificate_report',
      title: 'Suspicious certificate report',
      message: 'A certificate authenticity report is awaiting review.',
      link: '/admin',
    }]);
    return res.status(201).json({ reportId: report.id });
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ message: 'This certificate was already reported by this account' });
    throw error;
  }
}

async function adminCertificateReports(req, res) {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));
  const filter = req.query.status ? { status: req.query.status } : {};
  const [items, total] = await Promise.all([
    CertificateReport.find(filter)
      .populate('certificateId', 'payload')
      .populate('reportedProfileId', 'slug headline')
      .populate('reporterId', 'name')
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    CertificateReport.countDocuments(filter),
  ]);
  return res.json({ items, page, limit, total, pages: Math.ceil(total / limit) });
}

async function reviewCertificateReport(req, res) {
  const allowed = ['reviewing', 'resolved', 'dismissed'];
  if (!allowed.includes(req.body.status)) return res.status(400).json({ message: 'Invalid report status' });
  const report = await CertificateReport.findById(req.params.id);
  if (!report) return res.status(404).json({ message: 'Report not found' });
  report.status = req.body.status;
  report.clarification = String(req.body.clarification || '').trim().slice(0, 3000);
  report.resolutionNote = String(req.body.resolutionNote || '').trim().slice(0, 3000);
  report.reviewerId = req.user.id;
  report.reviewedAt = new Date();
  await report.save();
  await AuditLog.create({
    actorId: req.user.id,
    action: 'certificate_report_review',
    targetId: report.id,
    details: { status: report.status, clarification: report.clarification },
  });
  return res.json({ report });
}

module.exports = {
  syncLeaderboard,
  leaderboard,
  leaderboardHistory,
  updateLeaderboardPrivacy,
  adminAdjust,
  adminLeaderboard,
  submitVerification,
  verificationMine,
  adminVerifications,
  reviewVerification,
  reportCertificate,
  adminCertificateReports,
  reviewCertificateReport,
};
