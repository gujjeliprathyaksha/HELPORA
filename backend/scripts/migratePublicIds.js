require('dotenv').config();
const connectDatabase = require('../src/config/db');
const mongoose = require('mongoose');
const StudentProfile = require('../src/models/StudentProfile');
const { ensurePublicId } = require('../src/utils/publicId');

async function migrate() {
  await connectDatabase();
  const profiles = await StudentProfile.find({ $or: [{ publicId: { $exists: false } }, { publicId: null }, { publicId: '' }] });
  let created = 0;
  for (const profile of profiles) {
    await ensurePublicId(profile);
    created += 1;
  }
  console.log(`Assigned permanent publicId to ${created} profile(s).`);
  await mongoose.disconnect();
}

migrate().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
