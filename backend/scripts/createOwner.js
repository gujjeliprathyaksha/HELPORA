require('dotenv').config();
const mongoose = require('mongoose');
const User = require('../src/models/User');
const { adminPermissions } = require('../src/utils/permissions');

async function main() {
  const { MONGODB_URI, OWNER_NAME, OWNER_EMAIL, OWNER_PASSWORD } = process.env;
  if (!MONGODB_URI || !OWNER_NAME || !OWNER_EMAIL || !OWNER_PASSWORD) {
    throw new Error('Set MONGODB_URI, OWNER_NAME, OWNER_EMAIL, and OWNER_PASSWORD for this one-time command');
  }
  if (OWNER_PASSWORD.length < 16) throw new Error('OWNER_PASSWORD must contain at least 16 characters');
  await mongoose.connect(MONGODB_URI);
  if (await User.exists({ $or: [{ isPlatformOwner: true }, { role: 'owner' }] })) {
    throw new Error('A platform owner already exists; refusing to create another through this command');
  }
  if (await User.exists({ email: OWNER_EMAIL.toLowerCase() })) throw new Error('An account with OWNER_EMAIL already exists');
  await User.create({
    name: OWNER_NAME,
    email: OWNER_EMAIL,
    password: OWNER_PASSWORD,
    role: 'admin',
    isPlatformOwner: true,
    permissions: adminPermissions,
  });
  console.log('Initial Helpora platform-owner Admin account created.');
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
}).finally(async () => {
  await mongoose.disconnect();
});
