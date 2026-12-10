const mongoose = require('mongoose');

const certificateReportSchema = new mongoose.Schema({
  certificateId: { type: mongoose.Schema.Types.ObjectId, ref: 'PortfolioItem', required: true, index: true },
  workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: 'Workspace', default: null, index: true },
  reportedProfileId: { type: mongoose.Schema.Types.ObjectId, ref: 'StudentProfile', required: true, index: true },
  reporterId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  reason: { type: String, required: true, maxlength: 2000 },
  evidenceUrls: { type: [String], default: [] },
  clarification: { type: String, maxlength: 3000, default: '' },
  status: {
    type: String,
    enum: ['pending', 'reviewing', 'resolved', 'dismissed'],
    default: 'pending',
    index: true,
  },
  reviewerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  resolutionNote: { type: String, maxlength: 3000, default: '' },
  reviewedAt: { type: Date, default: null },
}, { timestamps: true });

certificateReportSchema.index({ certificateId: 1, reporterId: 1 }, { unique: true, sparse: true });

module.exports = mongoose.models.CertificateReport
  || mongoose.model('CertificateReport', certificateReportSchema);
