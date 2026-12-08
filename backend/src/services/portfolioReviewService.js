const StudentProfile = require('../models/StudentProfile');
const PortfolioSubmission = require('../models/PortfolioSubmission');
const Notification = require('../models/Notification');

async function moveToDraftAfterChange(userId, message) {
  const profile = await StudentProfile.findOne({ userId });
  if (!profile) return;
  const needsReview = profile.approvalStatus === 'approved' || profile.approvalStatus === 'pending';
  profile.approvalStatus = 'draft';
  profile.isPublished = false;
  profile.rejectionReason = '';
  await profile.save();
  if (!needsReview) return;

  await Promise.all([
    PortfolioSubmission.updateMany(
      { userId, status: 'pending' },
      {
        $set: {
          status: 'withdrawn',
          reviewedAt: new Date(),
          rejectionReason: 'Withdrawn because the student changed portfolio content.',
        },
      },
    ),
    Notification.create({
      userId,
      recipientRole: 'student',
      type: 'portfolio_changes_require_review',
      title: 'Portfolio changes saved',
      message: `${message} Your portfolio is private until it is approved again.`,
      link: '/dashboard/profile',
    }),
  ]);
}

module.exports = { moveToDraftAfterChange };
