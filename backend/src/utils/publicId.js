const crypto = require('crypto');
const StudentProfile = require('../models/StudentProfile');

function createPublicId(length = 16) {
  return crypto.randomBytes(Math.ceil(length * 0.75)).toString('base64url').slice(0, length);
}

async function ensurePublicId(profile) {
  if (profile.publicId) return profile.publicId;
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const publicId = createPublicId();
    try {
      profile.publicId = publicId;
      await profile.save();
      return publicId;
    } catch (error) {
      if (error?.code !== 11000) throw error;
      profile.publicId = undefined;
    }
  }
  throw new Error('Could not allocate a unique public portfolio ID');
}

module.exports = { createPublicId, ensurePublicId };
