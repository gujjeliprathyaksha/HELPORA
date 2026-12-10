const mongoose = require('mongoose');

const resumeBuilderSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true, index: true },
  workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: 'Workspace', default: null, index: true },
  template: { type: String, enum: ['classic', 'modern', 'compact'], default: 'modern' },
  summary: { type: String, default: '', maxlength: 3000 },
  sectionOrder: {
    type: [String],
    default: ['profile', 'contact', 'education', 'experience', 'skills', 'projects', 'certifications', 'achievements'],
  },
  hiddenSections: { type: [String], default: [] },
  versionCounter: { type: Number, min: 0, default: 0 },
}, { timestamps: true });

module.exports = mongoose.models.ResumeBuilder || mongoose.model('ResumeBuilder', resumeBuilderSchema);
