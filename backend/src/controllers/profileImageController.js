const crypto = require('crypto');
const fs = require('fs/promises');
const path = require('path');
const StudentProfile = require('../models/StudentProfile');
const { moveToDraftAfterChange } = require('../services/portfolioReviewService');
const { workspaceOwnerFilter } = require('../utils/workspace');

const defaultDirectory = path.resolve(__dirname, '../../uploads/profile-images');
const imageFormats = [
  { mimeType: 'image/png', extension: 'png', matches: (buffer) => buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) },
  { mimeType: 'image/jpeg', extension: 'jpg', matches: (buffer) => buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff },
  { mimeType: 'image/webp', extension: 'webp', matches: (buffer) => buffer.length >= 12 && buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP' },
];

function getImageDirectory() {
  return path.resolve(process.env.PROFILE_IMAGE_STORAGE_DIR || defaultDirectory);
}

function getOwnedFilename(imageUrl) {
  const match = /^\/api\/media\/profile\/([a-f0-9-]{36}\.(?:png|jpg|webp))$/i.exec(imageUrl || '');
  return match?.[1] || '';
}

async function upload(req, res) {
  if (!req.file) return res.status(400).json({ message: 'Choose a PNG, JPEG, or WebP image to upload' });
  const format = imageFormats.find((candidate) => candidate.matches(req.file.buffer));
  if (!format || req.file.mimetype !== format.mimeType) {
    return res.status(400).json({ message: 'The image content does not match a supported PNG, JPEG, or WebP format' });
  }
  const profile = await StudentProfile.findOne(workspaceOwnerFilter(req.user));
  if (!profile) return res.status(404).json({ message: 'Student profile not found' });

  const filename = `${crypto.randomUUID()}.${format.extension}`;
  const imagePath = path.join(getImageDirectory(), filename);
  await fs.mkdir(getImageDirectory(), { recursive: true });
  await fs.writeFile(imagePath, req.file.buffer, { flag: 'wx' });
  const previousFilename = getOwnedFilename(profile.brandKit?.profileImageUrl);
  let updatedProfile;
  try {
    await moveToDraftAfterChange(req.user.id, 'Your profile image was changed.', req.user.workspaceId);
    updatedProfile = await StudentProfile.findOneAndUpdate(
      workspaceOwnerFilter(req.user),
      { $set: { 'brandKit.profileImageUrl': `/api/media/profile/${filename}` } },
      { new: true, runValidators: true },
    );
    if (!updatedProfile) throw new Error('Student profile not found');
  } catch (error) {
    await fs.unlink(imagePath).catch((cleanupError) => {
      if (cleanupError.code !== 'ENOENT') console.error('Unable to remove incomplete profile image upload', cleanupError);
    });
    throw error;
  }

  if (previousFilename && previousFilename !== filename) {
    await fs.unlink(path.join(getImageDirectory(), previousFilename)).catch((error) => {
      if (error.code !== 'ENOENT') console.error('Unable to remove replaced profile image', error);
    });
  }
  return res.status(201).json({
    imageUrl: updatedProfile.brandKit.profileImageUrl,
    approvalStatus: updatedProfile.approvalStatus,
    isPublished: updatedProfile.isPublished,
  });
}

async function getPublicImage(req, res) {
  if (!/^[a-f0-9-]{36}\.(?:png|jpg|webp)$/i.test(req.params.filename)) {
    return res.status(404).json({ message: 'Profile image not found' });
  }
  const imagePath = path.join(getImageDirectory(), req.params.filename);
  try {
    await fs.access(imagePath);
  } catch (error) {
    if (error.code === 'ENOENT') return res.status(404).json({ message: 'Profile image not found' });
    throw error;
  }
  const contentTypes = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp' };
  res.set('Cache-Control', 'public, max-age=31536000, immutable');
  res.type(contentTypes[path.extname(req.params.filename).slice(1).toLowerCase()]);
  return res.sendFile(imagePath);
}

module.exports = { getPublicImage, upload };
