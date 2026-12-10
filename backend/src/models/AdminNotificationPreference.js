const mongoose = require('mongoose');

const adminNotificationPreferenceSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true, index: true },
  loginFrequency: { type: String, enum: ['off', 'suspicious', 'all'], default: 'suspicious' },
  emailEnabled: { type: Boolean, default: false },
}, { timestamps: true });

module.exports = mongoose.models.AdminNotificationPreference
  || mongoose.model('AdminNotificationPreference', adminNotificationPreferenceSchema);
