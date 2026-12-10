const mongoose = require('mongoose');

const studentDuplicateCandidateSchema = new mongoose.Schema({
  pairKey: { type: String, required: true, unique: true },
  studentIds: {
    type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true }],
    required: true,
    validate: { validator: (ids) => ids.length === 2, message: 'A candidate must contain exactly two students' },
  },
  normalizedName: { type: String, required: true, maxlength: 180 },
  source: { type: String, enum: ['registration', 'import'], required: true },
  status: { type: String, enum: ['pending', 'confirmed_duplicate', 'not_duplicate'], default: 'pending', index: true },
  reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  reviewedAt: { type: Date, default: null },
  reviewNotes: { type: String, default: '', maxlength: 500 },
}, { timestamps: true });

studentDuplicateCandidateSchema.index({ status: 1, createdAt: -1 });
module.exports = mongoose.models.StudentDuplicateCandidate
  || mongoose.model('StudentDuplicateCandidate', studentDuplicateCandidateSchema);
