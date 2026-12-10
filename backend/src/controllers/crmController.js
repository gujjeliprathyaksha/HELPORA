const ContactMessage = require('../models/ContactMessage');
const Notification = require('../models/Notification');
const StudentProfile = require('../models/StudentProfile');
const User = require('../models/User');
const { workspaceOwnerFilter } = require('../utils/workspace');

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

async function submitContact(req, res) {
  const profile = await StudentProfile.findOne({
    slug: req.params.slug,
    isPublished: true,
    approvalStatus: 'approved',
  }).select('_id userId slug workspaceId').lean();
  if (!profile) return res.status(404).json({ message: 'Published portfolio not found' });

  const owner = await User.findOne({ _id: profile.userId, role: 'student', isActive: true })
    .select('_id').lean();
  if (!owner) return res.status(404).json({ message: 'Published portfolio not found' });

  const submittedAt = new Date();
  const contact = await ContactMessage.create({
    ownerId: owner._id,
    ...(profile.workspaceId ? { workspaceId: profile.workspaceId } : {}),
    profileId: profile._id,
    profileSlug: profile.slug,
    senderName: req.body.name,
    senderEmail: req.body.email,
    message: req.body.message,
    statusHistory: [{ status: 'new', changedAt: submittedAt }],
    activityHistory: [{ action: 'message_received', details: 'New contact message received.', createdAt: submittedAt }],
  });

  await Notification.create({
    userId: owner._id,
    ...(profile.workspaceId ? { workspaceId: profile.workspaceId } : {}),
    recipientRole: 'student',
    relatedId: contact._id,
    type: 'contact_message',
    title: 'New contact message',
    message: `New message from ${req.body.name}.`,
    link: '/dashboard/crm',
  });

  return res.status(201).json({ message: 'Your message has been sent.' });
}

async function getOwnProfile(userId) {
  return StudentProfile.findOne({ userId }).select('_id workspaceId').lean();
}

async function listMessages(req, res) {
  const profile = await getOwnProfile(req.user._id);
  if (!profile) return res.status(404).json({ message: 'Student profile not found' });

  const { q, status, priority, page, limit, sortBy, sortOrder } = req.query;
  const filter = { ...workspaceOwnerFilter(req.user, 'ownerId'), profileId: profile._id };
  if (status !== 'all') filter.status = status;
  if (priority !== 'all') filter.priority = priority;
  if (q) {
    const search = new RegExp(escapeRegex(q), 'i');
    filter.$or = [{ senderName: search }, { senderEmail: search }, { message: search }];
  }

  const [messages, total] = await Promise.all([
    ContactMessage.find(filter).sort({ [sortBy]: sortOrder === 'asc' ? 1 : -1, _id: -1 })
      .skip((page - 1) * limit).limit(limit).lean(),
    ContactMessage.countDocuments(filter),
  ]);
  return res.json({
    messages,
    pagination: { page, limit, total, pages: Math.ceil(total / limit), sortBy, sortOrder },
  });
}

async function updateMessage(req, res) {
  const profile = await getOwnProfile(req.user._id);
  if (!profile) return res.status(404).json({ message: 'Student profile not found' });

  const message = await ContactMessage.findOne({
    _id: req.params.id,
    ownerId: req.user._id,
    ...(req.user.workspaceId ? { workspaceId: req.user.workspaceId } : {}),
    profileId: profile._id,
  });
  if (!message) return res.status(404).json({ message: 'Contact message not found' });

  const actorId = req.user._id;
  const changedFields = [];
  for (const field of ['status', 'priority', 'privateNotes', 'followUpAt']) {
    if (!Object.prototype.hasOwnProperty.call(req.body, field)) continue;
    const nextValue = req.body[field];
    const previousValue = message[field];
    const changed = field === 'followUpAt'
      ? (nextValue === null ? previousValue !== null : !previousValue || new Date(nextValue).getTime() !== previousValue.getTime())
      : nextValue !== previousValue;
    if (!changed) continue;

    message[field] = nextValue;
    changedFields.push(field);
    if (field === 'status') {
      message.statusHistory.push({ status: nextValue, changedBy: actorId });
    }
  }

  if (changedFields.length) {
    message.activityHistory.push({
      action: 'message_updated',
      actorId,
      details: `Updated ${changedFields.join(', ')}.`,
    });
    await message.save();
  }
  return res.json({ message });
}

module.exports = { submitContact, listMessages, updateMessage };
