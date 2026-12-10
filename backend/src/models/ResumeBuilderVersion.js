const mongoose = require('mongoose');

const resumeBuilderVersionSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: 'Workspace', default: null, index: true },
  versionNumber: { type: Number, required: true, min: 1 },
  snapshot: { type: mongoose.Schema.Types.Mixed, required: true },
}, { timestamps: true });

resumeBuilderVersionSchema.index({ userId: 1, versionNumber: 1 }, { unique: true });

module.exports = mongoose.models.ResumeBuilderVersion
  || mongoose.model('ResumeBuilderVersion', resumeBuilderVersionSchema);
