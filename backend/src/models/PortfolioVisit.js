const mongoose = require('mongoose');

const portfolioVisitSchema = new mongoose.Schema({
  ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: 'Workspace', default: null, index: true },
  visitorHash: { type: String, required: true, maxlength: 64 },
  day: { type: Date, required: true },
}, { timestamps: true });

portfolioVisitSchema.index({ ownerId: 1, visitorHash: 1, day: 1 }, { unique: true });
module.exports = mongoose.models.PortfolioVisit || mongoose.model('PortfolioVisit', portfolioVisitSchema);
