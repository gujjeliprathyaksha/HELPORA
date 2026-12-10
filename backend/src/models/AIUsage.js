const mongoose = require('mongoose');

const aiUsageSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: 'Workspace', default: null },
  day: { type: Date, required: true },
  messageCount: { type: Number, min: 0, default: 0 },
  expiresAt: { type: Date, required: true },
}, { timestamps: true });

aiUsageSchema.index({ userId: 1, workspaceId: 1, day: 1 }, { unique: true });
aiUsageSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

module.exports = mongoose.models.AIUsage || mongoose.model('AIUsage', aiUsageSchema);
