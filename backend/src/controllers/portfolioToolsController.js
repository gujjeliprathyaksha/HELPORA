const crypto = require('crypto');
const mongoose = require('mongoose');
const PortfolioItem = require('../models/PortfolioItem');
const PortfolioJourneyEvent = require('../models/PortfolioJourneyEvent');
const PortfolioUptimeCheck = require('../models/PortfolioUptimeCheck');
const StudentProfile = require('../models/StudentProfile');
const User = require('../models/User');
const Resume = require('../models/Resume');
const PlatformConfig = require('../models/PlatformConfig');
const { getPublicItems } = require('./profileController');
const { workspaceOwnerFilter } = require('../utils/workspace');

const allowedJourneyEvents = new Set(['page', 'section', 'project', 'resume']);

function hashSession(ownerId, sessionId) {
  if (!process.env.JWT_SECRET) throw new Error('JWT_SECRET is required to record anonymous portfolio journeys');
  return crypto.createHmac('sha256', process.env.JWT_SECRET)
    .update(`${ownerId}:${sessionId}`)
    .digest('hex');
}

async function recordJourneyEvent(req, res) {
  const { eventType, sessionId, target = '' } = req.body;
  const profile = await StudentProfile.findOne({
    $or: [{ slug: req.params.slug }, { publicId: req.params.slug }],
    isPublished: true,
    approvalStatus: 'approved',
  }).select('userId workspaceId').lean();
  if (!profile) return res.status(404).json({ message: 'Published portfolio not found' });
  if (!allowedJourneyEvents.has(eventType) || !/^[0-9a-f-]{36}$/i.test(sessionId)) {
    return res.status(400).json({ message: 'A valid event type and anonymous session identifier are required' });
  }
  await PortfolioJourneyEvent.create({
    ownerId: profile.userId,
    ...(profile.workspaceId ? { workspaceId: profile.workspaceId } : {}),
    sessionHash: hashSession(profile.userId, sessionId),
    eventType,
    target: String(target).trim().slice(0, 100),
  });
  return res.status(202).json({ recorded: true });
}

async function journey(req, res) {
  const events = await PortfolioJourneyEvent.find(workspaceOwnerFilter(req.user, 'ownerId'))
    .sort({ occurredAt: -1 })
    .limit(500)
    .select('sessionHash eventType target occurredAt')
    .lean();
  const sessions = new Map();
  const popular = new Map();
  for (const event of events) {
    if (!sessions.has(event.sessionHash)) sessions.set(event.sessionHash, []);
    sessions.get(event.sessionHash).push({
      type: event.eventType,
      target: event.target,
      at: event.occurredAt,
    });
    const key = JSON.stringify([event.eventType, event.target]);
    popular.set(key, (popular.get(key) || 0) + 1);
  }
  return res.json({
    totalEvents: events.length,
    uniqueJourneys: sessions.size,
    popularSteps: [...popular.entries()]
      .sort((left, right) => right[1] - left[1])
      .slice(0, 8)
      .map(([key, count]) => {
        const [type, target] = JSON.parse(key);
        return { type, target, count };
      }),
    recentJourneys: [...sessions.values()]
      .slice(0, 10)
      .map((steps) => steps.sort((left, right) => new Date(left.at) - new Date(right.at))),
  });
}

async function health(req, res) {
  const [profile, items] = await Promise.all([
    StudentProfile.findOne(workspaceOwnerFilter(req.user)).select('headline about slug').lean(),
    PortfolioItem.find({ ...workspaceOwnerFilter(req.user), isPublic: true }).select('type payload').lean(),
  ]);
  if (!profile) return res.status(404).json({ message: 'Student profile not found' });
  const issues = [];
  if (!(profile.headline || '').trim()) issues.push({ severity: 'warning', area: 'SEO', message: 'Add a professional headline to improve portfolio metadata.' });
  if (!(profile.about || '').trim()) issues.push({ severity: 'warning', area: 'Content', message: 'Add an About section so visitors can understand your focus.' });
  const projects = items.filter((item) => item.type === 'project');
  if (!projects.length) issues.push({ severity: 'warning', area: 'Projects', message: 'Publish at least one project to demonstrate your work.' });
  for (const project of projects) {
    const label = String(project.payload.title || 'Untitled project').slice(0, 80);
    if (!project.payload.description) issues.push({ severity: 'warning', area: 'Content', message: `${label} is missing a description.` });
    if (project.payload.featuredImage && !/^https?:\/\/\S+$/i.test(project.payload.featuredImage)) {
      issues.push({ severity: 'error', area: 'Images', message: `${label} has an invalid image URL.` });
    }
    for (const field of ['url', 'repositoryUrl']) {
      if (project.payload[field] && !/^https?:\/\/\S+$/i.test(project.payload[field])) {
        issues.push({ severity: 'error', area: 'Links', message: `${label} has an invalid ${field === 'url' ? 'live demo' : 'repository'} URL.` });
      }
    }
  }
  return res.json({
    checkedAt: new Date().toISOString(),
    score: Math.max(0, 100 - issues.reduce((total, issue) => total + (issue.severity === 'error' ? 20 : 10), 0)),
    issues,
    checks: { profile: true, publicContent: items.length, projectCount: projects.length },
    note: 'Link and image checks validate URL format only; remote URLs are not fetched.',
  });
}

async function preview(req, res) {
  const language = req.query.lang || 'en';
  if (!['en', 'te', 'hi'].includes(language)) {
    return res.status(400).json({ message: 'Language must be en, te, or hi' });
  }
  const [profile, user, items, resume, config] = await Promise.all([
    StudentProfile.findOne(workspaceOwnerFilter(req.user)).lean(),
    User.findById(req.user.id).select('name').lean(),
    PortfolioItem.find({ ...workspaceOwnerFilter(req.user), isPublic: true }).sort({ createdAt: -1 }).lean(),
    Resume.findOne({ ...workspaceOwnerFilter(req.user), isPublic: true }).select('originalName size').lean(),
    PlatformConfig.findOne({ key: 'platform' }).select('sections').lean(),
  ]);
  if (!profile || !user) return res.status(404).json({ message: 'Student profile not found' });
  const sectionVisibility = profile.sectionVisibility instanceof Map
    ? Object.fromEntries(profile.sectionVisibility)
    : profile.sectionVisibility || {};
  const enabledSections = config?.sections || new PlatformConfig().sections;
  const isSectionEnabled = (key) => enabledSections.includes(key) && sectionVisibility[key] !== false;
  const publicItems = getPublicItems(items, isSectionEnabled, language);
  const localized = profile.translations?.[language] || {};
  return res.json({
    profile: {
      name: user.name,
      slug: profile.slug,
      language,
      headline: localized.headline || profile.headline,
      about: isSectionEnabled('about') ? (localized.about || profile.about) : undefined,
      college: profile.college,
      degree: profile.degree,
      department: profile.department,
      graduationYear: profile.graduationYear,
      location: profile.location,
      careerObjective: isSectionEnabled('objective') ? (localized.careerObjective || profile.careerObjective) : undefined,
      email: undefined,
      phone: undefined,
      sectionVisibility,
      theme: profile.theme,
      brandKit: profile.brandKit,
      metaTitle: localized.metaTitle || `${user.name} — Portfolio`,
      metaDescription: localized.metaDescription || localized.about || localized.headline || profile.about || profile.headline,
      resume: resume && isSectionEnabled('resume')
        ? { originalName: resume.originalName, size: resume.size, url: `/api/public/${profile.slug}/resume` }
        : null,
      items: publicItems,
      preview: true,
    },
  });
}

async function checkUptime(req, res) {
  const startedAt = process.hrtime.bigint();
  const dbState = mongoose.connection.readyState === 1 ? 'connected' : 'disconnected';
  const responseTimeMs = Number(process.hrtime.bigint() - startedAt) / 1e6;
  const status = dbState === 'connected' ? 'up' : 'degraded';
  const check = await PortfolioUptimeCheck.create({
    ownerId: req.user.id,
    ...(req.user.workspaceId ? { workspaceId: req.user.workspaceId } : {}),
    status,
    database: dbState,
    responseTimeMs,
  });
  return res.json({ check });
}

async function uptimeHistory(req, res) {
  const checks = await PortfolioUptimeCheck.find(workspaceOwnerFilter(req.user, 'ownerId'))
    .sort({ checkedAt: -1 })
    .limit(100)
    .select('status database responseTimeMs checkedAt')
    .lean();
  return res.json({ checks });
}

module.exports = { recordJourneyEvent, journey, health, preview, checkUptime, uptimeHistory };
