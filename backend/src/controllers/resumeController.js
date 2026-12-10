const fs = require('fs/promises');
const path = require('path');
const crypto = require('crypto');
const Resume = require('../models/Resume');
const StudentProfile = require('../models/StudentProfile');
const PlatformConfig = require('../models/PlatformConfig');
const User = require('../models/User');
const { moveToDraftAfterChange } = require('../services/portfolioReviewService');
const { workspaceFields, workspaceOwnerFilter } = require('../utils/workspace');

const defaultResumeDirectory = path.resolve(__dirname, '../../uploads/resumes');
const maxBytes = 5 * 1024 * 1024;

function getResumeDirectory() {
  return path.resolve(process.env.RESUME_STORAGE_DIR || defaultResumeDirectory);
}

function storedPath(storedName) {
  if (!/^[a-f0-9-]+\.pdf$/i.test(storedName)) throw new Error('Invalid stored resume name');
  return path.join(getResumeDirectory(), storedName);
}

async function getMine(req, res) {
  const resume = await Resume.findOne(workspaceOwnerFilter(req.user))
    .select('originalName size isPublic downloadCount createdAt updatedAt')
    .lean();
  return res.json({ resume });
}

async function upload(req, res) {
  if (!req.file) return res.status(400).json({ message: 'Select a PDF resume to upload' });
  if (req.file.size > maxBytes || req.file.buffer.subarray(0, 5).toString() !== '%PDF-') {
    return res.status(400).json({ message: 'The uploaded file is not a valid PDF up to 5 MB' });
  }
  const storedName = `${crypto.randomUUID()}.pdf`;
  const originalName = req.file.originalname
    .split(/[\\/]/)
    .pop()
    .replace(/[\r\n\0]/g, '')
    .slice(0, 180);
  await fs.mkdir(getResumeDirectory(), { recursive: true });
  const newPath = storedPath(storedName);
  await fs.writeFile(newPath, req.file.buffer, { flag: 'wx' });
  let previous;
  let updated;
  try {
    await moveToDraftAfterChange(req.user.id, 'Your resume was changed.', req.user.workspaceId);
    previous = await Resume.findOne(workspaceOwnerFilter(req.user)).lean();
    updated = await Resume.findOneAndUpdate(
      workspaceOwnerFilter(req.user),
      {
        $set: {
          storedName,
          originalName,
          size: req.file.size,
          isPublic: req.body.isPublic === 'true',
        },
        $setOnInsert: { ...workspaceOwnerFilter(req.user), ...workspaceFields(req.user) },
      },
      { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true },
    );
    if (!updated) throw new Error('Resume metadata could not be saved');
  } catch (error) {
    await fs.unlink(newPath).catch((cleanupError) => {
      if (cleanupError.code !== 'ENOENT') console.error('Unable to remove incomplete resume upload', cleanupError);
    });
    throw error;
  }
  if (previous?.storedName && previous.storedName !== storedName) {
    await fs.unlink(storedPath(previous.storedName)).catch((error) => {
      if (error.code !== 'ENOENT') console.error('Unable to remove replaced resume file', error);
    });
  }
  return res.status(201).json({
    resume: {
      originalName: updated.originalName,
      size: updated.size,
      isPublic: updated.isPublic,
      updatedAt: updated.updatedAt,
    },
  });
}

async function setVisibility(req, res) {
  const exists = await Resume.exists(workspaceOwnerFilter(req.user));
  if (!exists) return res.status(404).json({ message: 'Upload a resume before changing its visibility' });
  const profile = req.body.isPublic
    ? await StudentProfile.findOne(workspaceOwnerFilter(req.user))
    : null;
  if (profile?.approvalStatus === 'approved' && profile.isPublished) {
    await moveToDraftAfterChange(req.user.id, 'Your resume visibility was changed.', req.user.workspaceId);
  }
  const resume = await Resume.findOneAndUpdate(
    workspaceOwnerFilter(req.user),
    { $set: { isPublic: req.body.isPublic } },
    { new: true, runValidators: true },
  ).select('originalName size isPublic updatedAt');
  if (!resume) return res.status(404).json({ message: 'Resume not found' });
  return res.json({ resume });
}

async function downloadMine(req, res, next) {
  const resume = await Resume.findOne(workspaceOwnerFilter(req.user)).lean();
  if (!resume) return res.status(404).json({ message: 'Resume not found' });
  return res.download(storedPath(resume.storedName), resume.originalName, async (error) => {
    if (error) return next(error);
    try {
      await Resume.updateOne({ _id: resume._id }, { $inc: { downloadCount: 1 } });
    } catch (trackingError) {
      return next(trackingError);
    }
  });
}

async function downloadPublic(req, res, next) {
  const profile = await StudentProfile.findOne({
    slug: req.params.slug,
    isPublished: true,
    approvalStatus: 'approved',
  }).lean();
  const sectionVisibility = profile?.sectionVisibility instanceof Map
    ? profile.sectionVisibility.get('resume')
    : profile?.sectionVisibility?.resume;
  const config = await PlatformConfig.findOne({ key: 'platform' }).select('sections').lean();
  const enabledSections = config?.sections || new PlatformConfig().sections;
  if (!profile || sectionVisibility === false || !enabledSections.includes('resume')) {
    return res.status(404).json({ message: 'Public resume not found' });
  }
  const owner = await User.findById(profile.userId).select('isActive').lean();
  if (!owner?.isActive) return res.status(404).json({ message: 'Public resume not found' });
  const resume = await Resume.findOne({ userId: profile.userId, ...(profile.workspaceId ? { workspaceId: profile.workspaceId } : {}), isPublic: true }).lean();
  if (!resume) return res.status(404).json({ message: 'Public resume not found' });
  return res.download(storedPath(resume.storedName), resume.originalName, async (error) => {
    if (error) return next(error);
    try {
      await Resume.updateOne({ _id: resume._id }, { $inc: { downloadCount: 1 } });
    } catch (trackingError) {
      return next(trackingError);
    }
  });
}

async function remove(req, res) {
  const resume = await Resume.findOne(workspaceOwnerFilter(req.user));
  if (!resume) return res.status(404).json({ message: 'Resume not found' });
  await moveToDraftAfterChange(req.user.id, 'Your resume was removed.', req.user.workspaceId);
  await resume.deleteOne();
  await fs.unlink(storedPath(resume.storedName)).catch((error) => {
    if (error.code !== 'ENOENT') console.error('Unable to remove deleted resume file', error);
  });
  return res.json({ deleted: true });
}

module.exports = { downloadMine, downloadPublic, getMine, remove, setVisibility, upload };
