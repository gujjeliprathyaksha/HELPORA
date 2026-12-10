const AIUsage = require('../models/AIUsage');

function getDailyLimit() {
  const configured = process.env.AI_DAILY_REQUEST_LIMIT || process.env.AI_DAILY_MESSAGE_LIMIT;
  const limit = configured === undefined || configured === '' ? 20 : Number(configured);
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 1000) {
    throw new Error('AI_DAILY_REQUEST_LIMIT must be an integer between 1 and 1000');
  }
  return limit;
}

function getUtcDay(now = new Date()) {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

function usageIdentity(user, now) {
  const day = getUtcDay(now);
  return {
    userId: user._id || user.id,
    workspaceId: user.workspaceId || null,
    day,
    expiresAt: new Date(day.getTime() + 90 * 24 * 60 * 60 * 1000),
  };
}

async function reserveDailyUsage(user, limit = getDailyLimit(), now = new Date()) {
  const { expiresAt, ...identity } = usageIdentity(user, now);
  const filter = { ...identity, messageCount: { $lt: limit } };
  try {
    return await AIUsage.findOneAndUpdate(
      filter,
      { $inc: { messageCount: 1 }, $setOnInsert: { expiresAt } },
      { new: true, upsert: true, setDefaultsOnInsert: true },
    );
  } catch (error) {
    if (error.code !== 11000) throw error;
    return AIUsage.findOneAndUpdate(
      filter,
      { $inc: { messageCount: 1 } },
      { new: true },
    );
  }
}

async function releaseDailyUsage(user, now = new Date()) {
  const { expiresAt: _expiresAt, ...identity } = usageIdentity(user, now);
  await AIUsage.updateOne(
    { ...identity, messageCount: { $gt: 0 } },
    { $inc: { messageCount: -1 } },
  );
}

async function getDailyUsage(user, limit = getDailyLimit(), now = new Date()) {
  const { expiresAt: _expiresAt, ...identity } = usageIdentity(user, now);
  const usage = await AIUsage.findOne(identity).select('messageCount').lean();
  const nextReset = new Date(identity.day.getTime() + 24 * 60 * 60 * 1000);
  const used = usage?.messageCount || 0;
  return { limit, used, remaining: Math.max(0, limit - used), resetsAt: nextReset };
}

module.exports = { getDailyLimit, getDailyUsage, getUtcDay, releaseDailyUsage, reserveDailyUsage };
