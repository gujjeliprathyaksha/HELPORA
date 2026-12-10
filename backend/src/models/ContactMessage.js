const mongoose = require('mongoose');

const statusHistorySchema = new mongoose.Schema({
  status: {
    type: String,
    enum: ['new', 'reviewed', 'contacted', 'interview', 'in_progress', 'completed', 'archived', 'read', 'replied'],
    required: true,
  },
  changedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  changedAt: { type: Date, default: Date.now },
}, { _id: false });

const activitySchema = new mongoose.Schema({
  action: { type: String, required: true, maxlength: 80 },
  actorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  details: { type: String, default: '', maxlength: 500 },
  createdAt: { type: Date, default: Date.now },
}, { _id: false });

const contactMessageSchema = new mongoose.Schema({
  ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: 'Workspace', default: null, index: true },
  profileId: { type: mongoose.Schema.Types.ObjectId, ref: 'StudentProfile', required: true },
  profileSlug: { type: String, required: true, trim: true, lowercase: true, maxlength: 60 },
  senderName: { type: String, required: true, trim: true, maxlength: 120 },
  senderEmail: { type: String, required: true, trim: true, lowercase: true, maxlength: 254 },
  message: { type: String, required: true, trim: true, maxlength: 10000 },
  status: { type: String, enum: ['new', 'reviewed', 'contacted', 'interview', 'in_progress', 'completed', 'archived'], default: 'new', index: true },
  statusHistory: { type: [statusHistorySchema], default: [] },
  priority: { type: String, enum: ['low', 'normal', 'high'], default: 'normal', index: true },
  privateNotes: { type: String, default: '', maxlength: 5000 },
  followUpAt: { type: Date, default: null },
  activityHistory: { type: [activitySchema], default: [] },
}, { timestamps: true });

contactMessageSchema.index({ ownerId: 1, profileId: 1, createdAt: -1 });
contactMessageSchema.index({ ownerId: 1, profileId: 1, status: 1, createdAt: -1 });
contactMessageSchema.index({ ownerId: 1, profileId: 1, priority: 1, createdAt: -1 });
contactMessageSchema.index({ ownerId: 1, profileId: 1, followUpAt: 1 });

module.exports = mongoose.models.ContactMessage
  || mongoose.model('ContactMessage', contactMessageSchema);
