const mongoose = require('mongoose');

const notificationSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
  workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: 'Workspace', default: null, index: true },
  relatedId: { type: mongoose.Schema.Types.ObjectId, default: null, index: true },
  recipientRole: { type: String, enum: ['student', 'admin'], required: true },
  type: { type: String, required: true, maxlength: 80 },
  title: { type: String, required: true, maxlength: 160 },
  message: { type: String, required: true, maxlength: 1000 },
  link: { type: String, default: '', maxlength: 300 },
  severity: { type: String, enum: ['info', 'warning', 'critical'], default: 'info' },
  readAt: { type: Date, default: null },
}, { timestamps: true });

notificationSchema.index({ userId: 1, recipientRole: 1, createdAt: -1 });
module.exports = mongoose.models.Notification || mongoose.model('Notification', notificationSchema);
