const mongoose = require('mongoose');

const portfolioItemSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: 'Workspace', default: null, index: true },
  type: {
    type: String,
    required: true,
    enum: ['skill', 'project', 'education', 'certification', 'experience', 'internship', 'fellowship', 'achievement', 'social-link', 'career-preference', 'blog', 'testimonial', 'learning', 'code-example', 'interview-question', 'skill-verification'],
  },
  payload: { type: mongoose.Schema.Types.Mixed, required: true },
  isPublic: { type: Boolean, default: true },
}, { timestamps: true, minimize: false });

portfolioItemSchema.index({ userId: 1, type: 1, createdAt: -1 });
portfolioItemSchema.index({ userId: 1, isPublic: 1 });
module.exports = mongoose.models.PortfolioItem || mongoose.model('PortfolioItem', portfolioItemSchema);
