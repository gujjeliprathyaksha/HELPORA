const mongoose = require('mongoose');

const portfolioSubmissionSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: 'Workspace', default: null, index: true },
  profileId: { type: mongoose.Schema.Types.ObjectId, ref: 'StudentProfile', required: true },
  status: { type: String, enum: ['pending', 'approved', 'rejected', 'withdrawn'], required: true, index: true },
  rejectionReason: { type: String, default: '', maxlength: 500 },
  submittedAt: { type: Date, required: true, default: Date.now },
  reviewedAt: { type: Date, default: null },
  reviewerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
}, { timestamps: true });

portfolioSubmissionSchema.index(
  { userId: 1, status: 1 },
  { unique: true, partialFilterExpression: { status: 'pending' } },
);
portfolioSubmissionSchema.index({ status: 1, submittedAt: 1 });

module.exports = mongoose.models.PortfolioSubmission
  || mongoose.model('PortfolioSubmission', portfolioSubmissionSchema);
