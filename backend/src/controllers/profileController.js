const crypto = require('crypto');
const StudentProfile = require('../models/StudentProfile');
const PortfolioItem = require('../models/PortfolioItem');
const User = require('../models/User');
const Notification = require('../models/Notification');
const Resume = require('../models/Resume');
const PlatformConfig = require('../models/PlatformConfig');
const PortfolioVisit = require('../models/PortfolioVisit');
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
  blog: 'blog',
  testimonial: 'testimonials',
  learning: 'learning-journey',
  'skill-verification': 'skills',
};
const ownerOnlyItemTypes = new Set(['code-example', 'interview-question', 'skill-verification']);

function getPublicItems(items, isSectionEnabled, language) {
  const verifiedEvidence = items
    .filter((item) => item.type === 'skill-verification' && item.isPublic && item.payload.status === 'verified')
    .map((item) => ({
      skill: String(item.payload.skill || '').toLocaleLowerCase(),
      evidenceType: item.payload.evidenceType,
      evidenceUrl: item.payload.evidenceUrl,
    }));
  return items
    .filter((item) => !ownerOnlyItemTypes.has(item.type))
    .filter((item) => isSectionEnabled(itemSections[item.type] || item.type))
    .filter((item) => item.type !== 'blog' || item.payload.status === 'published')
    .map(({ _id, type, payload }) => {
      const { translations, ...basePayload } = payload;
      const localized = translations?.[language] || {};
      if (type !== 'skill') return { id: _id, type, ...basePayload, ...localized };
      const evidence = verifiedEvidence.filter((entry) => entry.skill === String(localized.name || basePayload.name || '').toLocaleLowerCase());
      return {
        id: _id,
        type,
        ...basePayload,
        ...localized,
        verificationStatus: evidence.length ? 'verified' : 'unverified',
        verificationEvidence: evidence.map(({ evidenceType, evidenceUrl }) => ({ evidenceType, evidenceUrl })),
      };
    });
}

async function trackPublicVisit(req, ownerId) {
  if (!process.env.JWT_SECRET) throw new Error('JWT_SECRET is required to safely record portfolio visits');
  const day = new Date();
  day.setUTCHours(0, 0, 0, 0);
  const visitorHash = crypto.createHmac('sha256', process.env.JWT_SECRET)
    .update(`${req.ip}|${String(req.get('user-agent') || '').slice(0, 512)}`)
    .digest('hex');
  try {
    await PortfolioVisit.updateOne(
      { ownerId, visitorHash, day },
      { $setOnInsert: { ownerId, visitorHash, day } },
      { upsert: true },
    );
  } catch (error) {
    if (error.code !== 11000) throw error;
  }
}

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
  const language = req.query.lang || 'en';
  if (!['en', 'te', 'hi'].includes(language)) {
    return res.status(400).json({ message: 'Language must be en, te, or hi' });
  }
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
  await trackPublicVisit(req, profile.userId);
  const sectionVisibility = profile.sectionVisibility instanceof Map
    ? Object.fromEntries(profile.sectionVisibility)
    : profile.sectionVisibility || {};
  const enabledSections = config?.sections || new PlatformConfig().sections;
  const isSectionEnabled = (key) => enabledSections.includes(key) && sectionVisibility[key] !== false;
  const publicItems = getPublicItems(items, isSectionEnabled, language);
  const localizedProfile = profile.translations?.[language] || {};
  const publicProfile = {
    name: user.name,
    slug: profile.slug,
    language,
    headline: localizedProfile.headline || profile.headline,
    about: isSectionEnabled('about') ? (localizedProfile.about || profile.about) : undefined,
    college: profile.college,
    degree: profile.degree,
    department: profile.department,
    graduationYear: profile.graduationYear,
    location: profile.location,
    careerObjective: isSectionEnabled('objective') ? (localizedProfile.careerObjective || profile.careerObjective) : undefined,
    email: profile.emailPublic ? user.email : undefined,
    phone: profile.phonePublic ? profile.phone : undefined,
    sectionVisibility,
    theme: profile.theme,
    brandKit: profile.brandKit,
    metaTitle: localizedProfile.metaTitle || `${user.name} — Portfolio`,
    metaDescription: localizedProfile.metaDescription || localizedProfile.about || localizedProfile.headline || profile.about || profile.headline,
    resume: resume && isSectionEnabled('resume')
      ? { originalName: resume.originalName, size: resume.size, url: `/api/public/${profile.slug}/resume` }
      : null,
    items: publicItems,
  };
  return res.json({ profile: publicProfile });
}

function escapeVCard(value) {
  return String(value || '')
    .replace(/\\/g, '\\\\')
    .replace(/\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

async function downloadBusinessCard(req, res) {
  const profile = await StudentProfile.findOne({
    slug: req.params.slug,
    isPublished: true,
    approvalStatus: 'approved',
  }).lean();
  if (!profile) return res.status(404).json({ message: 'Published portfolio not found' });
  const [user, links] = await Promise.all([
    User.findById(profile.userId).select('name email isActive').lean(),
    PortfolioItem.find({ userId: profile.userId, type: 'social-link', isPublic: true }).select('payload').lean(),
  ]);
  if (!user || !user.isActive) return res.status(404).json({ message: 'Published portfolio not found' });
  const lines = [
    'BEGIN:VCARD',
    'VERSION:3.0',
    `FN:${escapeVCard(user.name)}`,
    `TITLE:${escapeVCard(profile.headline)}`,
    `URL:${escapeVCard(`${process.env.CLIENT_URL || 'http://127.0.0.1:5173'}/portfolio/${profile.slug}`)}`,
  ];
  if (profile.emailPublic) lines.push(`EMAIL:${escapeVCard(user.email)}`);
  if (profile.phonePublic && profile.phone) lines.push(`TEL:${escapeVCard(profile.phone)}`);
  for (const { payload } of links) {
    if (/^https?:\/\//i.test(payload.url || '')) {
      lines.push(`URL;TYPE=${escapeVCard(payload.platform || 'SOCIAL')}:${escapeVCard(payload.url)}`);
    }
  }
  lines.push('END:VCARD');
  res.type('text/vcard');
  res.attachment(`${profile.slug}.vcf`);
  return res.send(`${lines.join('\r\n')}\r\n`);
}

module.exports = { getMine, getPublic, updateMine, downloadBusinessCard, getPublicItems };
