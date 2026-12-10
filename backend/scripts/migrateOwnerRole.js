require('dotenv').config();
const mongoose = require('mongoose');
const User = require('../src/models/User');
const { adminPermissions } = require('../src/utils/permissions');

async function main() {
  const { MONGODB_URI } = process.env;
  if (!MONGODB_URI) throw new Error('Set MONGODB_URI before migrating existing owner accounts');
  await mongoose.connect(MONGODB_URI);
  const result = await User.updateMany(
    { role: 'owner' },
    { $set: { role: 'admin', isPlatformOwner: true, permissions: adminPermissions } },
  );
  const remaining = await User.countDocuments({ role: 'owner' });
  if (remaining) throw new Error(`Owner-role migration incomplete; ${remaining} account(s) remain`);
  console.log(`Migrated ${result.modifiedCount} owner account(s) to platform-owner Admin accounts.`);
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
}).finally(async () => {
  if (mongoose.connection.readyState) await mongoose.disconnect();
});
