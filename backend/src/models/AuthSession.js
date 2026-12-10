const mongoose = require('mongoose');

const authSessionSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: 'Workspace', default: null, index: true },
  sessionHash: { type: String, required: true, unique: true, select: false },
  browser: { type: String, default: 'Unknown', maxlength: 40 },
  platform: { type: String, default: 'Unknown', maxlength: 40 },
  device: { type: String, default: 'Desktop', maxlength: 20 },
  ipHash: { type: String, default: '', maxlength: 64, select: false },
  lastActivityAt: { type: Date, required: true, default: Date.now, index: true },
  expiresAt: { type: Date, required: true, index: true },
  revokedAt: { type: Date, default: null, index: true },
  revokedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
}, { timestamps: true });

authSessionSchema.index({ userId: 1, revokedAt: 1, expiresAt: 1 });
module.exports = mongoose.models.AuthSession || mongoose.model('AuthSession', authSessionSchema);
