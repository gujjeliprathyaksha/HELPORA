const mongoose = require('mongoose');

const questionSnapshotSchema = new mongoose.Schema({
  questionId: { type: String, required: true },
  prompt: { type: String, required: true },
  options: { type: [String], required: true },
  correctOption: { type: Number, required: true },
  skill: { type: String, default: '' },
}, { _id: false });

const answerSchema = new mongoose.Schema({
  questionId: { type: String, required: true },
  selectedOption: { type: Number, required: true },
}, { _id: false });

const skillScoreSchema = new mongoose.Schema({
  skill: { type: String, required: true },
  correct: { type: Number, required: true },
  total: { type: Number, required: true },
  score: { type: Number, required: true },
}, { _id: false });

const assessmentAttemptSchema = new mongoose.Schema({
  assessmentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Assessment', required: true, index: true },
  studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: 'Workspace', default: null, index: true },
  assessmentTitle: { type: String, required: true },
  durationMinutes: { type: Number, required: true },
  passingScore: { type: Number, required: true },
  startedAt: { type: Date, required: true },
  deadlineAt: { type: Date, required: true, index: true },
  submittedAt: { type: Date, default: null },
  status: { type: String, enum: ['in_progress', 'submitted'], default: 'in_progress', index: true },
  questions: { type: [questionSnapshotSchema], required: true },
  answers: { type: [answerSchema], default: [] },
  score: { type: Number, min: 0, max: 100, default: null },
  passed: { type: Boolean, default: null },
  correctCount: { type: Number, min: 0, default: null },
  skillScores: { type: [skillScoreSchema], default: [] },
}, { timestamps: true });

assessmentAttemptSchema.index({ studentId: 1, assessmentId: 1, createdAt: -1 });

module.exports = mongoose.models.AssessmentAttempt
  || mongoose.model('AssessmentAttempt', assessmentAttemptSchema);
