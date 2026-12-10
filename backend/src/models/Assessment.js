const mongoose = require('mongoose');

const questionSchema = new mongoose.Schema({
  prompt: { type: String, required: true, trim: true, maxlength: 1200 },
  options: { type: [String], required: true, validate: (options) => options.length >= 2 && options.length <= 6 },
  correctOption: { type: Number, required: true, min: 0, max: 5 },
  skill: { type: String, trim: true, maxlength: 120, default: '' },
});

const assessmentSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true, maxlength: 180 },
  description: { type: String, trim: true, maxlength: 4000, default: '' },
  durationMinutes: { type: Number, required: true, min: 1, max: 240 },
  passingScore: { type: Number, required: true, min: 0, max: 100 },
  questions: { type: [questionSchema], required: true, validate: (questions) => questions.length >= 1 && questions.length <= 100 },
  assignToAll: { type: Boolean, default: true },
  assignedStudentIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  isActive: { type: Boolean, default: false, index: true },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
}, { timestamps: true });

assessmentSchema.index({ isActive: 1, createdAt: -1 });

module.exports = mongoose.models.Assessment || mongoose.model('Assessment', assessmentSchema);
