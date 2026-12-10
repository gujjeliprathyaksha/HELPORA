const AuditLog = require('../models/AuditLog');
const Notification = require('../models/Notification');
const PortfolioItem = require('../models/PortfolioItem');

async function listPending(_req, res) {
  const items = await PortfolioItem.find({ type: 'skill-verification', 'payload.status': 'pending' })
    .populate({ path: 'userId', select: 'name email' })
    .sort({ createdAt: 1 })
    .limit(100)
    .lean();
  return res.json({
    items: items.map(({ _id, userId, payload, createdAt }) => ({
      id: _id,
      owner: userId ? { id: userId._id, name: userId.name, email: userId.email } : null,
      ...payload,
      createdAt,
    })),
  });
}

async function review(req, res) {
  const item = await PortfolioItem.findOne({
    _id: req.params.id,
    type: 'skill-verification',
    'payload.status': 'pending',
  });
  if (!item) return res.status(404).json({ message: 'Skill evidence was not found' });
  const reviewedAt = new Date();
  item.payload = {
    ...item.payload,
    status: req.body.decision,
    reviewerNote: req.body.note || '',
    reviewerId: req.user.id,
    reviewedAt,
  };
  await item.save();
  await Promise.all([
    AuditLog.create({
      actorId: req.user.id,
      action: `skill_evidence_${req.body.decision}`,
      targetId: item._id,
      details: { ownerId: item.userId, skill: item.payload.skill },
    }),
    Notification.create({
      userId: item.userId,
      ...(item.workspaceId ? { workspaceId: item.workspaceId } : {}),
      recipientRole: 'student',
      relatedId: item._id,
      type: `skill_evidence_${req.body.decision}`,
      title: req.body.decision === 'verified' ? 'Skill evidence verified' : 'Skill evidence needs updates',
      message: req.body.note || `Your evidence for ${item.payload.skill} was ${req.body.decision}.`,
      link: '/dashboard/skill-verification',
    }),
  ]);
  return res.json({
    item: {
      id: item.id,
      ...item.payload,
      isPublic: item.isPublic,
    },
  });
}

module.exports = { listPending, review };
