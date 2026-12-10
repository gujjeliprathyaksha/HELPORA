const StudentProfile = require('../models/StudentProfile');
const PortfolioItem = require('../models/PortfolioItem');
const PortfolioSubmission = require('../models/PortfolioSubmission');
const Notification = require('../models/Notification');
const { notifyAdminsSafely } = require('../services/adminNotificationService');
const AuditLog = require('../models/AuditLog');
const User = require('../models/User');
const { workspaceFields, workspaceOwnerFilter } = require('../utils/workspace');

async function submit(req, res) {
  const ownerFilter = workspaceOwnerFilter(req.user);
  const tenantFields = workspaceFields(req.user);
  const profile = await StudentProfile.findOne(ownerFilter);
  if (!profile) return res.status(404).json({ message: 'Student profile not found' });
  if (!profile.headline.trim() || !profile.about.trim()) {
    return res.status(400).json({ message: 'Add a professional headline and about section before submitting for review' });
  }
  const publicItemCount = await PortfolioItem.countDocuments({ ...ownerFilter, isPublic: true });
  if (!publicItemCount) return res.status(400).json({ message: 'Add at least one public portfolio item before submitting' });
  if (profile.approvalStatus === 'pending') {
    return res.status(409).json({ message: 'Your portfolio is already awaiting review' });
  }

  const submittedAt = new Date();
  let submission;
  try {
    submission = await PortfolioSubmission.create({
      userId: req.user.id,
      ...tenantFields,
      profileId: profile.id,
      status: 'pending',
      submittedAt,
    });
    await profile.updateOne({
      $set: {
        approvalStatus: 'pending',
        rejectionReason: '',
        submittedAt,
        isPublished: false,
      },
    });
    await Notification.insertMany([{
      userId: req.user.id,
      ...tenantFields,
      relatedId: submission.id,
      recipientRole: 'student',
      type: 'portfolio_submitted',
      title: 'Portfolio submitted',
      message: 'Your portfolio has been sent to an administrator for review.',
      link: '/dashboard',
    }, {
      relatedId: submission.id,
      recipientRole: 'admin',
      type: 'portfolio_review_requested',
      title: 'Portfolio review requested',
      message: `${req.user.name} submitted a portfolio for approval.`,
      link: '/admin',
    }]);
  } catch (error) {
    if (submission) {
      await Promise.all([
        PortfolioSubmission.deleteOne({ _id: submission.id, status: 'pending' }),
        StudentProfile.updateOne(
          { _id: profile.id, userId: req.user.id, ...tenantFields, approvalStatus: 'pending', submittedAt },
          { $set: { approvalStatus: 'draft', rejectionReason: '', submittedAt: null, isPublished: false } },
        ),
        Notification.deleteMany({ relatedId: submission.id }),
      ]);
    }
    throw error;
  }
  return res.status(201).json({ submission });
}

async function history(req, res) {
  const submissions = await PortfolioSubmission.find(workspaceOwnerFilter(req.user))
    .sort({ submittedAt: -1 })
    .limit(50)
    .lean();
  return res.json({ submissions });
}

async function listPending(req, res) {
  const allowedStatuses = ['pending', 'approved', 'rejected'];
  if (req.query.status && !allowedStatuses.includes(req.query.status)) {
    return res.status(400).json({ message: 'Unsupported submission status' });
  }
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));
  const filter = req.query.status
    ? { status: req.query.status }
    : { status: 'pending' };
  const [submissions, total] = await Promise.all([
    PortfolioSubmission.find(filter)
      .populate({ path: 'userId', select: 'name email' })
      .populate({ path: 'profileId', select: 'slug headline about college department' })
      .sort({ submittedAt: 1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    PortfolioSubmission.countDocuments(filter),
  ]);
  return res.json({ submissions, page, limit, total });
}

async function review(req, res) {
  const { decision, reason = '' } = req.body;
  if (!['approved', 'rejected'].includes(decision)) {
    return res.status(400).json({ message: 'Decision must be approved or rejected' });
  }
  if (decision === 'rejected' && reason.trim().length < 5) {
    return res.status(400).json({ message: 'Provide a rejection reason of at least five characters' });
  }
  const profileUpdate = {
    approvalStatus: decision,
    rejectionReason: decision === 'rejected' ? reason.trim().slice(0, 500) : '',
    isPublished: decision === 'approved',
    approvedAt: decision === 'approved' ? new Date() : null,
  };
  const pendingSubmission = await PortfolioSubmission.findOne({ _id: req.params.id, status: 'pending' });
  if (!pendingSubmission) return res.status(404).json({ message: 'Pending submission not found' });
  const profile = await StudentProfile.findOneAndUpdate(
    { _id: pendingSubmission.profileId, userId: pendingSubmission.userId, approvalStatus: 'pending' },
    { $set: profileUpdate },
    { new: true },
  );
  if (!profile) return res.status(409).json({ message: 'The portfolio changed after it was submitted; ask the student to resubmit' });
  const submission = await PortfolioSubmission.findOneAndUpdate(
    { _id: pendingSubmission.id, status: 'pending' },
    {
      $set: {
        status: decision,
        rejectionReason: profileUpdate.rejectionReason,
        reviewedAt: new Date(),
        reviewerId: req.user.id,
      },
    },
    { new: true },
  );
  if (!submission) {
    await StudentProfile.findOneAndUpdate(
      { _id: profile.id, userId: pendingSubmission.userId, approvalStatus: decision },
      { $set: { approvalStatus: 'draft', isPublished: false, rejectionReason: '', approvedAt: null } },
    );
    return res.status(409).json({ message: 'The submission changed while it was being reviewed; refresh the queue' });
  }
  const student = await User.findById(submission.userId).select('name');
  if (!student) return res.status(404).json({ message: 'Student account no longer exists' });

  const approved = decision === 'approved';
  await Promise.all([
    Notification.create({
      userId: submission.userId,
      ...(submission.workspaceId ? { workspaceId: submission.workspaceId } : {}),
      relatedId: submission.id,
      recipientRole: 'student',
      type: approved ? 'portfolio_approved' : 'portfolio_rejected',
      title: approved ? 'Portfolio approved' : 'Portfolio needs changes',
      message: approved
        ? 'Your portfolio has been approved and is now public.'
        : `Your portfolio was not approved: ${profileUpdate.rejectionReason}`,
      link: approved ? `/portfolio/${profile.slug}` : '/dashboard/profile',
    }),
    AuditLog.create({
      actorId: req.user.id,
      action: `portfolio_${decision}`,
      targetId: submission.userId,
      details: { submissionId: submission.id, reason: profileUpdate.rejectionReason },
    }),
  ]);
  await notifyAdminsSafely({
    type: `portfolio_${decision}`,
    title: approved ? 'Portfolio approved' : 'Portfolio rejected',
    message: `${student.name}'s portfolio was ${decision}.`,
    link: '/admin',
    severity: approved ? 'info' : 'warning',
    excludeUserId: req.user.id,
  });
  return res.json({ submission, profile: { slug: profile.slug, approvalStatus: profile.approvalStatus } });
}

module.exports = { history, listPending, review, submit };
