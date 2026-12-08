const mongoose = require('mongoose');

const configSchema = new mongoose.Schema({
  key: { type: String, unique: true, default: 'platform', immutable: true },
  categories: {
    skills: { type: [String], default: ['Frontend', 'Backend', 'Database', 'Programming', 'Tools', 'Soft skills'] },
    projects: { type: [String], default: ['Web', 'Mobile', 'AI', 'Other'] },
    certificates: { type: [String], default: ['Technical', 'Professional', 'Other'] },
    achievements: { type: [String], default: ['Award', 'Competition', 'Training', 'Milestone'] },
    career: { type: [String], default: ['Full-time', 'Internship', 'Freelance', 'Remote'] },
    education: { type: [String], default: ['School', 'Intermediate', 'Graduation', 'Postgraduation', 'Other'] },
  },
  sections: { type: [String], default: ['about', 'objective', 'skills', 'education', 'projects', 'certifications', 'experience', 'internships', 'fellowships', 'achievements', 'social-links', 'career-preferences', 'blog', 'testimonials', 'learning-journey', 'resume'] },
  featureFlags: { type: Map, of: Boolean, default: {} },
  announcements: { type: [String], default: [] },
}, { timestamps: true, minimize: false });

module.exports = mongoose.models.PlatformConfig || mongoose.model('PlatformConfig', configSchema);
