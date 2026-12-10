const AuditLog = require('../models/AuditLog');
const StudentAcademicRecord = require('../models/StudentAcademicRecord');
const User = require('../models/User');
const { workspaceFields, workspaceOwnerFilter } = require('../utils/workspace');

async function getMine(req, res) {
  const record = await StudentAcademicRecord.findOne(workspaceOwnerFilter(req.user)).lean();
  return res.json({ record });
}

async function assign(req, res) {
  const student = await User.findOne({ _id: req.params.id, role: 'student' }).select('_id workspaceId').lean();
  if (!student) return res.status(404).json({ message: 'Student account not found' });
  const record = await StudentAcademicRecord.findOneAndUpdate(
    { userId: student._id, ...(student.workspaceId ? { workspaceId: student.workspaceId } : {}) },
    { $set: { ...req.body, assignedBy: req.user.id }, $setOnInsert: { userId: student._id, ...workspaceFields(student) } },
    { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true },
  );
  await AuditLog.create({
    actorId: req.user.id,
    action: 'student_academic_record_updated',
    targetId: student._id,
    details: { fields: Object.keys(req.body) },
  });
  return res.json({ record });
}

module.exports = { assign, getMine };
