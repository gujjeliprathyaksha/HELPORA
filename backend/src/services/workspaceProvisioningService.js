const mongoose = require('mongoose');
const User = require('../models/User');
const Workspace = require('../models/Workspace');
const StudentProfile = require('../models/StudentProfile');
const { createPublicId } = require('../utils/publicId');
const { slugify } = require('../utils/slug');

async function availableSlug(name) {
  const base = slugify(name) || 'student';
  let slug = base;
  for (let suffix = 2; await StudentProfile.exists({ slug }); suffix += 1) {
    slug = `${base}-${suffix}`;
  }
  return slug;
}

async function createStudentWorkspace({ name, email, password, onboardingSource = null, batchTag = '', createdBy = null }) {
  const userId = new mongoose.Types.ObjectId();
  const workspaceId = new mongoose.Types.ObjectId();
  let userCreated = false;
  let workspaceCreated = false;
  let profileCreated = false;

  try {
    const user = new User({
      _id: userId,
      name,
      email,
      password,
      role: 'student',
      workspaceId,
    });
    await user.save();
    userCreated = true;

    await Workspace.create({
      _id: workspaceId,
      ownerId: userId,
      createdBy,
      name: `${name.trim().slice(0, 105)}'s Workspace`,
    });
    workspaceCreated = true;

    const profile = await StudentProfile.create({
      userId,
      workspaceId,
      slug: await availableSlug(name),
      publicId: createPublicId(),
      headline: '',
      emailPublic: false,
      onboardingSource,
      batchTag,
    });
    profileCreated = true;
    return { user, workspace: { id: workspaceId }, profile };
  } catch (error) {
    const cleanups = [];
    if (profileCreated) cleanups.push(StudentProfile.deleteOne({ userId }));
    if (workspaceCreated) cleanups.push(Workspace.deleteOne({ _id: workspaceId }));
    if (userCreated) cleanups.push(User.deleteOne({ _id: userId }));
    const results = await Promise.allSettled(cleanups);
    for (const result of results) {
      if (result.status === 'rejected') {
        console.error('Unable to clean up incomplete student workspace provisioning', result.reason);
      }
    }
    throw error;
  }
}

module.exports = { createStudentWorkspace };
