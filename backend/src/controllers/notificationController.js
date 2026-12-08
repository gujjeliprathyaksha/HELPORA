const Notification = require('../models/Notification');

function recipientFilter(user) {
  return user.role === 'admin'
    ? { recipientRole: 'admin', userId: null }
    : { recipientRole: 'student', userId: user.id };
}

async function list(req, res) {
  const filter = recipientFilter(req.user);
  const [notifications, unreadCount] = await Promise.all([
    Notification.find(filter).sort({ createdAt: -1 }).limit(50).lean(),
    Notification.countDocuments({ ...filter, readAt: null }),
  ]);
  return res.json({ notifications, unreadCount });
}

async function markRead(req, res) {
  const notification = await Notification.findOneAndUpdate(
    { _id: req.params.id, ...recipientFilter(req.user) },
    { $set: { readAt: new Date() } },
    { new: true },
  );
  if (!notification) return res.status(404).json({ message: 'Notification not found' });
  return res.json({ notification });
}

module.exports = { list, markRead };
