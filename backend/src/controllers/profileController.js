const StudentProfile = require('../models/StudentProfile');
const PortfolioItem = require('../models/PortfolioItem');
const User = require('../models/User');
const Notification = require('../models/Notification');
const Resume = require('../models/Resume');
const PlatformConfig = require('../models/PlatformConfig');
const { moveToDraftAfterChange } = require('../services/portfolioReviewService');

const itemSections = {
  skill: 'skills',
  project: 'projects',
  education: 'education',
  certification: 'certifications',
  experience: 'experience',
  internship: 'internships',
  fellowship: 'fellowships',
  achievement: 'achievements',
  'social-link': 'social-links',
  'career-preference': 'career-preferences',
};

async function getMine(req, res) {
  const [profile, user] = await Promise.all([
    StudentProfile.findOne({ userId: req.user.id }).lean(),
    User.findById(req.user.id).select('name email').lean(),
  ]);
  if (!profile) return res.status(404).json({ message: 'Student profile not found' });
  return res.json({ profile: { ...profile, name: user.name, email: user.email } });
}

async function updateMine(req, res) {
  await moveToDraftAfterChange(req.user.id, 'Your profile was updated.');
  const profile = await StudentProfile.findOneAndUpdate(
    { userId: req.user.id },
    { $set: req.body },
    { new: true, runValidators: true },
  );
  if (!profile) return res.status(404).json({ message: 'Student profile not found' });
  await Notification.create({
    userId: req.user.id,
    recipientRole: 'student',
    type: 'profile_updated',
    title: 'Profile updated',
    message: 'Your profile changes were saved.',
    link: '/dashboard/profile',
  });
  return res.json({ profile });
}

async function getPublic(req, res) {
  const profile = await StudentProfile.findOne({
    slug: req.params.slug,
    isPublished: true,
    approvalStatus: 'approved',
  }).lean();
  if (!profile) return res.status(404).json({ message: 'Published portfolio not found' });
  const [user, items, resume, config] = await Promise.all([
    User.findById(profile.userId).select('name email isActive').lean(),
    PortfolioItem.find({ userId: profile.userId, isPublic: true }).sort({ createdAt: -1 }).lean(),
    Resume.findOne({ userId: profile.userId, isPublic: true }).select('originalName size').lean(),
    PlatformConfig.findOne({ key: 'platform' }).select('sections').lean(),
  ]);
  if (!user || !user.isActive) return res.status(404).json({ message: 'Published portfolio not found' });
  const sectionVisibility = profile.sectionVisibility instanceof Map
    ? Object.fromEntries(profile.sectionVisibility)
    : profile.sectionVisibility || {};
  const enabledSections = config?.sections || new PlatformConfig().sections;
  const isSectionEnabled = (key) => enabledSections.includes(key) && sectionVisibility[key] !== false;
  const publicItems = items
    .filter((item) => isSectionEnabled(itemSections[item.type] || item.type))
    .map(({ _id, type, payload }) => ({ id: _id, type, ...payload }));
  const publicProfile = {
    name: user.name,
    slug: profile.slug,
    headline: profile.headline,
    about: isSectionEnabled('about') ? profile.about : undefined,
    college: profile.college,
    degree: profile.degree,
    department: profile.department,
    graduationYear: profile.graduationYear,
    location: profile.location,
    careerObjective: isSectionEnabled('objective') ? profile.careerObjective : undefined,
    email: profile.emailPublic ? user.email : undefined,
    phone: profile.phonePublic ? profile.phone : undefined,
    sectionVisibility,
    theme: profile.theme,
    resume: resume && isSectionEnabled('resume')
      ? { originalName: resume.originalName, size: resume.size, url: `/api/public/${profile.slug}/resume` }
      : null,
    items: publicItems,
  };
  return res.json({ profile: publicProfile });
}

module.exports = { getMine, getPublic, updateMine };
