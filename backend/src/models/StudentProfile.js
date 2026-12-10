const mongoose = require('mongoose');

const themeSchema = new mongoose.Schema({
  layout: { type: String, default: 'modern', maxlength: 50 },
  sectionOrder: { type: [String], default: [] },
  qrVersion: { type: Number, default: 1, min: 1, max: 100000 },
  primaryColor: { type: String, default: '#8b5cf6', match: /^#[0-9a-fA-F]{6}$/ },
  secondaryColor: { type: String, default: '#3b82f6', match: /^#[0-9a-fA-F]{6}$/ },
  backgroundColor: { type: String, default: '#080b18', match: /^#[0-9a-fA-F]{6}$/ },
  gradientStart: { type: String, default: '#8b5cf6', match: /^#[0-9a-fA-F]{6}$/ },
  gradientEnd: { type: String, default: '#3b82f6', match: /^#[0-9a-fA-F]{6}$/ },
  font: { type: String, default: 'system', maxlength: 50 },
  animationEnabled: { type: Boolean, default: true },
}, { _id: false });

const brandKitSchema = new mongoose.Schema({
  monogram: { type: String, default: '', maxlength: 5 },
  logoUrl: { type: String, default: '', maxlength: 2048 },
  profileImageUrl: { type: String, default: '', maxlength: 2048 },
  bannerUrl: { type: String, default: '', maxlength: 2048 },
  accentColor: { type: String, default: '#8b5cf6', match: /^#[0-9a-fA-F]{6}$/ },
  secondaryColor: { type: String, default: '#3b82f6', match: /^#[0-9a-fA-F]{6}$/ },
}, { _id: false });

const studentProfileSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true, index: true },
  workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: 'Workspace', default: null, index: true },
  slug: { type: String, required: true, unique: true, lowercase: true, trim: true, match: /^[a-z0-9]+(?:-[a-z0-9]+)*$/ },
  publicId: { type: String, unique: true, sparse: true, index: true, trim: true, match: /^[A-Za-z0-9_-]{10,64}$/ },
  onboardingSource: { type: mongoose.Schema.Types.ObjectId, ref: 'OnboardingQR', default: null },
  batchTag: { type: String, default: '', maxlength: 80, trim: true },
  gender: { type: String, enum: ['', 'female', 'male', 'non-binary', 'prefer-not-to-say'], default: '' },
  dateOfBirth: { type: Date, default: null },
  rollNumber: { type: String, default: '', maxlength: 50, trim: true },
  yearOfStudy: { type: String, default: '', maxlength: 50, trim: true },
  cgpa: { type: Number, min: 0, max: 10, default: null },
  languages: { type: [String], default: [] },
  profileCompletion: { type: Number, min: 0, max: 100, default: 0 },
  profileStatus: { type: String, enum: ['draft', 'published'], default: 'draft' },
  headline: { type: String, default: '', maxlength: 180 },
  about: { type: String, default: '', maxlength: 5000 },
  college: { type: String, default: '', maxlength: 200 },
  degree: { type: String, default: '', maxlength: 150 },
  department: { type: String, default: '', maxlength: 150 },
  graduationYear: { type: Number, min: 1900, max: 2200, default: null },
  location: { type: String, default: '', maxlength: 200 },
  careerObjective: { type: String, default: '', maxlength: 3000 },
  phone: { type: String, default: '', maxlength: 40 },
  emailPublic: { type: Boolean, default: false },
  phonePublic: { type: Boolean, default: false },
  isPublished: { type: Boolean, default: false },
  approvalStatus: { type: String, enum: ['draft', 'pending', 'approved', 'rejected'], default: 'draft', index: true },
  rejectionReason: { type: String, default: '', maxlength: 500 },
  submittedAt: { type: Date, default: null },
  approvedAt: { type: Date, default: null },
  leaderboardParticipate: { type: Boolean, default: true },
  sectionVisibility: { type: Map, of: Boolean, default: {} },
  theme: { type: themeSchema, default: () => ({}) },
  brandKit: { type: brandKitSchema, default: () => ({}) },
  translations: { type: mongoose.Schema.Types.Mixed, default: {} },
}, { timestamps: true });

studentProfileSchema.index({ isPublished:  1, college: 1, department: 1, graduationYear: 1 });
module.exports = mongoose.models.StudentProfile || mongoose.model('StudentProfile', studentProfileSchema);
