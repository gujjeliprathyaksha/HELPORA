const mongoose = require('mongoose');

const portfolioUptimeCheckSchema = new mongoose.Schema({
  ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: 'Workspace', default: null, index: true },
  status: { type: String, enum: ['up', 'degraded', 'down'], required: true },
  database: { type: String, enum: ['connected', 'disconnected'], required: true },
  responseTimeMs: { type: Number, min: 0, required: true },
  checkedAt: { type: Date, default: Date.now, index: true },
}, { timestamps: false });

portfolioUptimeCheckSchema.index({ ownerId: 1, checkedAt: -1 });
module.exports = mongoose.models.PortfolioUptimeCheck || mongoose.model('PortfolioUptimeCheck', portfolioUptimeCheckSchema);
