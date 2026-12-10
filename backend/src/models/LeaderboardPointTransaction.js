const mongoose = require('mongoose');

const pointTransactionSchema = new mongoose.Schema({
  studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: 'Workspace', default: null, index: true },
  points: { type: Number, required: true, min: -1000, max: 1000 },
  reason: { type: String, required: true, maxlength: 160 },
  sourceType: { type: String, required: true, maxlength: 80 },
  sourceId: { type: String, required: true, maxlength: 100 },
  awardedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  adjustment: { type: Boolean, default: false },
  month: { type: String, maxlength: 7, required: true },
}, { timestamps: true });

pointTransactionSchema.index({ studentId: 1, sourceType: 1, sourceId: 1 }, { unique: true });
pointTransactionSchema.index({ studentId: 1, month: 1 });

module.exports = mongoose.models.LeaderboardPointTransaction
  || mongoose.model('LeaderboardPointTransaction', pointTransactionSchema);
