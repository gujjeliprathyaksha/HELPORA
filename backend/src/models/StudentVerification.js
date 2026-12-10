const mongoose = require('mongoose');

const verificationHistorySchema = new mongoose.Schema({
  status: { type: String, required: true },
  changedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  changedAt: { type: Date, default: Date.now },
  note: { type: String, maxlength: 2000, default: '' },
}, { _id: false });

const studentVerificationSchema = new mongoose.Schema({
  studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true, index: true },
  workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: 'Workspace', default: null, index: true },
  institution: { type: String, maxlength: 200, default: '' },
  studentIdNumber: { type: String, maxlength: 100, default: '' },
  department: { type: String, maxlength: 150, default: '' },
  documents: [{
    filename: String,
    originalName: String,
    mimeType: String,
    size: Number,
  }],
  status: {
    type: String,
    enum: ['not_submitted', 'pending', 'under_review', 'verified', 'rejected', 'resubmission_required'],
    default: 'not_submitted',
    index: true,
  },
  feedback: { type: String, maxlength: 3000, default: '' },
  internalNotes: { type: String, maxlength: 5000, default: '' },
  reviewerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  reviewedAt: { type: Date, default: null },
  history: { type: [verificationHistorySchema], default: [] },
}, { timestamps: true });

module.exports = mongoose.models.StudentVerification
  || mongoose.model('StudentVerification', studentVerificationSchema);
