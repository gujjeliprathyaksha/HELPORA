const mongoose = require('mongoose');

const analyticsEventSchema = new mongoose.Schema({
  ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: 'Workspace', default: null, index: true },
  profileId: { type: mongoose.Schema.Types.ObjectId, ref: 'StudentProfile', required: true, index: true },
  eventType: {
    type: String,
    enum: ['portfolio_view', 'section_view', 'project_view', 'share', 'qr_visit', 'resume_download'],
    required: true,
  },
  target: { type: String, maxlength: 160, default: '' },
  visitorHash: { type: String, maxlength: 128, default: '' },
  day: { type: String, maxlength: 10, required: true, index: true },
  source: { type: String, enum: ['direct', 'qr', 'share', 'internal'], default: 'direct' },
}, { timestamps: true });

analyticsEventSchema.index({ ownerId: 1, day: 1, eventType: 1 });
analyticsEventSchema.index({ profileId: 1, createdAt: -1 });
analyticsEventSchema.index({ createdAt: 1 }, { expireAfterSeconds: 365 * 24 * 60 * 60 });

module.exports = mongoose.models.PortfolioAnalyticsEvent
  || mongoose.model('PortfolioAnalyticsEvent', analyticsEventSchema);
