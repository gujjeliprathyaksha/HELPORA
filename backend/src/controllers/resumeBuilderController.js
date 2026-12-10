const mongoose = require('mongoose');
const PortfolioItem = require('../models/PortfolioItem');
const ResumeBuilder = require('../models/ResumeBuilder');
const ResumeBuilderVersion = require('../models/ResumeBuilderVersion');
const StudentProfile = require('../models/StudentProfile');
const User = require('../models/User');
const { workspaceFields, workspaceOwnerFilter } = require('../utils/workspace');

const sectionTypes = {
  education: 'education',
  experience: 'experience',
  skills: 'skill',
  projects: 'project',
  certifications: 'certification',
  achievements: 'achievement',
};
const sectionNames = ['profile', 'contact', ...Object.keys(sectionTypes)];

function text(value, maxLength = 2000) {
  return typeof value === 'string' ? value.trim().slice(0, maxLength) : '';
}

function textList(value) {
  if (Array.isArray(value)) return value.filter((entry) => typeof entry === 'string').map((entry) => text(entry, 120)).filter(Boolean);
  if (typeof value === 'string') return value.split(/[,\n]/).map((entry) => text(entry, 120)).filter(Boolean);
  return [];
}

function projectProfile(profile, user) {
  return {
    name: user.name,
    headline: text(profile.headline, 180),
    location: text(profile.location, 200),
    college: text(profile.college, 200),
    degree: text(profile.degree, 150),
    department: text(profile.department, 150),
    graduationYear: profile.graduationYear || null,
  };
}

function projectItem(type, payload) {
  if (type === 'education') return {
    institution: text(payload.institution || payload.school || payload.organization),
    degree: text(payload.degree || payload.title),
    field: text(payload.field || payload.fieldOfStudy || payload.department),
    startDate: text(payload.startDate || payload.startYear, 40),
    endDate: text(payload.endDate || payload.endYear, 40),
    description: text(payload.description),
  };
  if (type === 'experience') return {
    role: text(payload.role || payload.title),
    organization: text(payload.company || payload.organization || payload.institution),
    location: text(payload.location, 200),
    startDate: text(payload.startDate, 40),
    endDate: text(payload.endDate, 40),
    description: text(payload.description),
  };
  if (type === 'skill') return {
    name: text(payload.name, 120),
    level: text(payload.level || payload.proficiency, 80),
    category: text(payload.category, 120),
    description: text(payload.description, 500),
  };
  if (type === 'project') return {
    title: text(payload.title || payload.name, 180),
    role: text(payload.role, 120),
    technologies: textList(payload.technologies || payload.techStack),
    description: text(payload.description),
    results: text(payload.results),
    repositoryUrl: text(payload.repositoryUrl || payload.githubUrl, 2048),
    liveUrl: text(payload.liveUrl || payload.demoUrl, 2048),
  };
  if (type === 'certification') return {
    name: text(payload.name || payload.title, 180),
    issuer: text(payload.issuer || payload.organization, 180),
    issueDate: text(payload.issueDate, 40),
    credentialId: text(payload.credentialId, 120),
    credentialUrl: text(payload.credentialUrl, 2048),
  };
  return {
    title: text(payload.title || payload.name, 180),
    organization: text(payload.organization || payload.issuer, 180),
    date: text(payload.date || payload.achievedAt, 40),
    description: text(payload.description),
  };
}

function settingsPayload(builder) {
  return {
    template: builder.template,
    summary: builder.summary,
    sectionOrder: builder.sectionOrder,
    hiddenSections: builder.hiddenSections,
  };
}

async function loadResumeData(userId, workspaceId) {
  const tenantFields = workspaceId ? { workspaceId } : {};
  const [profile, user, items] = await Promise.all([
    StudentProfile.findOne({ userId, ...tenantFields }).lean(),
    User.findById(userId).select('name email').lean(),
    PortfolioItem.find({ userId, ...tenantFields }).sort({ createdAt: -1 }).lean(),
  ]);
  if (!profile || !user) return null;
  const sections = Object.fromEntries(Object.entries(sectionTypes).map(([section, type]) => [
    section,
    items.filter((item) => item.type === type).map((item) => projectItem(type, item.payload || {})),
  ]));
  return {
    profile: projectProfile(profile, user),
    contact: { email: user.email, phone: text(profile.phone, 40) },
    sections,
  };
}

function createSnapshot(builder, source) {
  return {
    template: builder.template,
    summary: text(builder.summary, 3000),
    sectionOrder: builder.sectionOrder.filter((section) => sectionNames.includes(section)),
    hiddenSections: builder.hiddenSections.filter((section) => sectionNames.includes(section)),
    profile: source.profile,
    contact: source.contact,
    sections: source.sections,
  };
}

async function getBuilder(req, res) {
  const ownerFilter = workspaceOwnerFilter(req.user);
  const tenantFields = workspaceFields(req.user);
  const [builder, source, versions] = await Promise.all([
    ResumeBuilder.findOneAndUpdate(
      ownerFilter,
      { $setOnInsert: { ...ownerFilter, ...tenantFields } },
      { new: true, upsert: true, setDefaultsOnInsert: true },
    ),
    loadResumeData(req.user.id, req.user.workspaceId),
    ResumeBuilderVersion.find(ownerFilter)
      .sort({ versionNumber: -1 })
      .limit(20)
      .select('versionNumber createdAt')
      .lean(),
  ]);
  if (!source) return res.status(404).json({ message: 'Student profile not found' });
  return res.json({
    settings: settingsPayload(builder),
    resume: createSnapshot(builder, source),
    versions: versions.map(({ _id, versionNumber, createdAt }) => ({ id: _id, versionNumber, createdAt })),
  });
}

async function updateBuilder(req, res) {
  const ownerFilter = workspaceOwnerFilter(req.user);
  const builder = await ResumeBuilder.findOneAndUpdate(
    ownerFilter,
    {
      $set: {
        template: req.body.template,
        summary: req.body.summary,
        sectionOrder: req.body.sectionOrder,
        hiddenSections: req.body.hiddenSections,
      },
      $setOnInsert: { ...ownerFilter, ...workspaceFields(req.user) },
    },
    { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true },
  );
  return res.json({ settings: settingsPayload(builder) });
}

async function createVersion(req, res) {
  const ownerFilter = workspaceOwnerFilter(req.user);
  const source = await loadResumeData(req.user.id, req.user.workspaceId);
  if (!source) return res.status(404).json({ message: 'Student profile not found' });
  const builder = await ResumeBuilder.findOneAndUpdate(
    ownerFilter,
    { $setOnInsert: { ...ownerFilter, ...workspaceFields(req.user) }, $inc: { versionCounter: 1 } },
    { new: true, upsert: true, setDefaultsOnInsert: true },
  );
  const version = await ResumeBuilderVersion.create({
    userId: req.user.id,
    ...workspaceFields(req.user),
    versionNumber: builder.versionCounter,
    snapshot: createSnapshot(builder, source),
  });
  const expiredVersions = await ResumeBuilderVersion.find(ownerFilter)
    .sort({ versionNumber: -1 })
    .skip(20)
    .select('_id')
    .lean();
  if (expiredVersions.length) {
    await ResumeBuilderVersion.deleteMany({
      ...ownerFilter,
      _id: { $in: expiredVersions.map((entry) => entry._id) },
    });
  }
  return res.status(201).json({
    version: {
      id: version.id,
      versionNumber: version.versionNumber,
      createdAt: version.createdAt,
      snapshot: version.snapshot,
    },
  });
}

async function listVersions(req, res) {
  const versions = await ResumeBuilderVersion.find(workspaceOwnerFilter(req.user))
    .sort({ versionNumber: -1 })
    .limit(20)
    .select('versionNumber createdAt')
    .lean();
  return res.json({
    versions: versions.map(({ _id, versionNumber, createdAt }) => ({ id: _id, versionNumber, createdAt })),
  });
}

async function getVersion(req, res) {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid resume version ID' });
  const version = await ResumeBuilderVersion.findOne({ _id: req.params.id, ...workspaceOwnerFilter(req.user) }).lean();
  if (!version) return res.status(404).json({ message: 'Resume version not found' });
  return res.json({
    version: {
      id: version._id,
      versionNumber: version.versionNumber,
      createdAt: version.createdAt,
      snapshot: version.snapshot,
    },
  });
}

module.exports = { createVersion, getBuilder, getVersion, listVersions, updateBuilder };
