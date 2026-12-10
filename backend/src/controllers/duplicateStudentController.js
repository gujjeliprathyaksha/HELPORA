const AuditLog = require('../models/AuditLog');
const StudentDuplicateCandidate = require('../models/StudentDuplicateCandidate');

async function listPending(_req, res) {
  const candidates = await StudentDuplicateCandidate.find({ status: 'pending' })
    .populate('studentIds', 'name email createdAt')
    .sort({ createdAt: -1 })
    .lean();
  return res.json({ candidates });
}

async function review(req, res) {
  const candidate = await StudentDuplicateCandidate.findOneAndUpdate(
    { _id: req.params.id, status: 'pending' },
    {
      $set: {
        status: req.body.status,
        reviewNotes: req.body.notes || '',
        reviewedBy: req.user.id,
        reviewedAt: new Date(),
      },
    },
    { new: true, runValidators: true },
  );
  if (!candidate) return res.status(404).json({ message: 'Pending duplicate candidate not found' });
  await AuditLog.create({
    actorId: req.user.id,
    action: req.body.status === 'confirmed_duplicate' ? 'student_duplicate_confirmed' : 'student_duplicate_dismissed',
    targetId: candidate._id,
    details: { studentIds: candidate.studentIds, notes: candidate.reviewNotes },
  });
  return res.json({ candidate });
}

module.exports = { listPending, review };
