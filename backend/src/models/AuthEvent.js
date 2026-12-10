const mongoose = require('mongoose');

const authEventSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
  workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: 'Workspace', default: null, index: true },
  eventType: {
    type: String,
    enum: ['login_success', 'login_failure', 'logout', 'session_expired', 'password_reset_requested', 'password_reset', 'account_created', 'session_revoked'],
    required: true,
    index: true,
  },
  succeeded: { type: Boolean, required: true },
  displayName: { type: String, default: '', maxlength: 120 },
  identifierLabel: { type: String, default: '', maxlength: 254 },
  identifierHash: { type: String, default: '', maxlength: 64, select: false },
  sessionHash: { type: String, default: '', maxlength: 64, select: false },
  ipHash: { type: String, default: '', maxlength: 64, select: false },
  browser: { type: String, default: 'Unknown', maxlength: 40 },
  platform: { type: String, default: 'Unknown', maxlength: 40 },
  device: { type: String, default: 'Desktop', maxlength: 20 },
  failureCode: { type: String, enum: ['', 'bad_credentials', 'account_inactive'], default: '' },
}, { timestamps: { createdAt: true, updatedAt: false } });

authEventSchema.index({ createdAt: -1 });
authEventSchema.index({ userId: 1, createdAt: -1 });
authEventSchema.index({ eventType: 1, createdAt: -1 });
authEventSchema.index({ workspaceId: 1, createdAt: -1 });
module.exports = mongoose.models.AuthEvent || mongoose.model('AuthEvent', authEventSchema);
