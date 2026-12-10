const mongoose = require('mongoose');

const portfolioJourneyEventSchema = new mongoose.Schema({
  ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: 'Workspace', default: null, index: true },
  sessionHash: { type: String, required: true, maxlength: 64 },
  eventType: { type: String, enum: ['page', 'section', 'project', 'resume'], required: true },
  target: { type: String, default: '', maxlength: 100 },
  occurredAt: { type: Date, default: Date.now },
}, { timestamps: false });

portfolioJourneyEventSchema.index({ occurredAt: 1 }, { expireAfterSeconds: 90 * 24 * 60 * 60 });
portfolioJourneyEventSchema.index({ ownerId: 1, occurredAt: -1 });
portfolioJourneyEventSchema.index({ ownerId: 1, sessionHash: 1, occurredAt: 1 });

module.exports = mongoose.models.PortfolioJourneyEvent || mongoose.model('PortfolioJourneyEvent', portfolioJourneyEventSchema);
