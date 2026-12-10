const mongoose = require('mongoose');

const teamMemberSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  role: { type: String, enum: ['owner', 'admin', 'member'], required: true },
  joinedAt: { type: Date, default: Date.now },
}, { _id: false });

const teamInvitationSchema = new mongoose.Schema({
  inviteeId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  invitedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  role: { type: String, enum: ['admin', 'member'], default: 'member' },
  status: { type: String, enum: ['pending', 'accepted', 'rejected'], default: 'pending' },
  respondedAt: { type: Date, default: null },
}, { timestamps: true });

const teamProjectSchema = new mongoose.Schema({
  ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: 'Workspace', default: null, index: true },
  title: { type: String, required: true, maxlength: 180 },
  description: { type: String, maxlength: 8000, default: '' },
  technologies: { type: [String], default: [] },
  screenshots: { type: [String], default: [] },
  repositoryUrl: { type: String, maxlength: 2048, default: '' },
  liveUrl: { type: String, maxlength: 2048, default: '' },
  progress: { type: Number, min: 0, max: 100, default: 0 },
  isPublic: { type: Boolean, default: false },
  members: { type: [teamMemberSchema], default: [] },
  invitations: { type: [teamInvitationSchema], default: [] },
}, { timestamps: true });

teamProjectSchema.index({ ownerId: 1, createdAt: -1 });
teamProjectSchema.index({ 'members.userId': 1, isPublic: 1 });

module.exports = mongoose.models.TeamProject
  || mongoose.model('TeamProject', teamProjectSchema);
