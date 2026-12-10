const StudentDuplicateCandidate = require('../models/StudentDuplicateCandidate');
const User = require('../models/User');

function normalizeName(name) {
  return String(name || '')
    .normalize('NFKC')
    .toLocaleLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

async function recordRegistrationNameMatches(user) {
  const normalizedName = normalizeName(user.name);
  if (!normalizedName) return;
  const existingStudents = await User.find({
    role: 'student',
    _id: { $ne: user._id },
    name: { $regex: `^${escapeRegex(user.name.trim())}$`, $options: 'i' },
  }).select('_id').lean();

  for (const student of existingStudents) {
    const studentIds = [String(student._id), String(user._id)].sort();
    try {
      await StudentDuplicateCandidate.updateOne(
        { pairKey: studentIds.join(':') },
        {
          $setOnInsert: {
            pairKey: studentIds.join(':'),
            studentIds,
            normalizedName,
            source: 'registration',
          },
        },
        { upsert: true },
      );
    } catch (error) {
      if (error.code !== 11000) throw error;
    }
  }
}

module.exports = { normalizeName, recordRegistrationNameMatches };
