const mongoose = require('mongoose');

const onboardingQRSchema = new mongoose.Schema({
  code: { type: String, required: true, unique: true, index: true, trim: true, match: /^[A-Za-z0-9_-]{10,64}$/ },
  label: { type: String, required: true, trim: true, maxlength: 120 },
  batchTag: { type: String, default: '', trim: true, maxlength: 80 },
  expiresAt: { type: Date, default: null },
  isActive: { type: Boolean, default: true },
  scanCount: { type: Number, default: 0, min: 0 },
  registeredCount: { type: Number, default: 0, min: 0 },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
}, { timestamps: true });

module.exports = mongoose.models.OnboardingQR || mongoose.model('OnboardingQR', onboardingQRSchema);
