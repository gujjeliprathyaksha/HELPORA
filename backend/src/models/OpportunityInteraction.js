const mongoose = require('mongoose');

const opportunityInteractionSchema = new mongoose.Schema({
  studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: 'Workspace', default: null, index: true },
  opportunityId: { type: mongoose.Schema.Types.ObjectId, ref: 'CareerOpportunity', required: true, index: true },
  kind: { type: String, enum: ['bookmark', 'application'], required: true },
  status: {
    type: String,
    enum: ['saved', 'applied', 'shortlisted', 'interview', 'selected', 'rejected'],
    default: 'saved',
  },
  applicationUrlUsed: { type: String, maxlength: 2048, default: '' },
  notes: { type: String, maxlength: 2000, default: '' },
  statusHistory: [{
    status: String,
    changedAt: { type: Date, default: Date.now },
    changedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  }],
}, { timestamps: true });

opportunityInteractionSchema.index({ studentId: 1, opportunityId: 1, kind: 1 }, { unique: true });
opportunityInteractionSchema.index({ opportunityId: 1, kind: 1, status: 1 });

module.exports = mongoose.models.OpportunityInteraction
  || mongoose.model('OpportunityInteraction', opportunityInteractionSchema);
