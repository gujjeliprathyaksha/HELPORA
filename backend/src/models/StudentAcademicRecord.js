const mongoose = require('mongoose');

const studentAcademicRecordSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true, index: true },
  workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: 'Workspace', default: null, index: true },
  department: { type: String, trim: true, default: '', maxlength: 150 },
  course: { type: String, trim: true, default: '', maxlength: 150 },
  year: { type: String, trim: true, default: '', maxlength: 50 },
  batch: { type: String, trim: true, default: '', maxlength: 80 },
  semester: { type: String, trim: true, default: '', maxlength: 50 },
  assignedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
}, { timestamps: true });

module.exports = mongoose.models.StudentAcademicRecord
  || mongoose.model('StudentAcademicRecord', studentAcademicRecordSchema);
