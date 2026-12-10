const mongoose = require('mongoose');

const resumeSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true, index: true },
  workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: 'Workspace', default: null, index: true },
  storedName: { type: String, required: true, match: /^[a-f0-9-]+\.pdf$/i },
  originalName: { type: String, required: true, maxlength: 180 },
  size: { type: Number, required: true, max: 5242880 },
  isPublic: { type: Boolean, default: false },
  downloadCount: { type: Number, min: 0, default: 0 },
}, { timestamps: true });

module.exports = mongoose.models.Resume || mongoose.model('Resume', resumeSchema);
