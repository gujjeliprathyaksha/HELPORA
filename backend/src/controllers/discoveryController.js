const StudentProfile = require('../models/StudentProfile');
const PortfolioItem = require('../models/PortfolioItem');
const User = require('../models/User');
const PlatformConfig = require('../models/PlatformConfig');

async function search(req, res) {
  const { q, college, department, graduationYear, skill, page, limit } = req.query;
  const config = await PlatformConfig.findOne({ key: 'platform' }).select('sections').lean();
  const enabledSections = config?.sections || new PlatformConfig().sections;
  const showSkills = enabledSections.includes('skills');
  const filter = { isPublished: true, approvalStatus: 'approved' };
  if (college) filter.college = new RegExp(college.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
  if (department) filter.department = new RegExp(department.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
  if (graduationYear) filter.graduationYear = graduationYear;
  if (q) {
    const safeQuery = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const nameMatches = await User.find({ name: new RegExp(safeQuery, 'i'), isActive: true }).distinct('_id');
    filter.$or = [
      { userId: { $in: nameMatches } },
      { headline: new RegExp(safeQuery, 'i') },
      { college: new RegExp(safeQuery, 'i') },
      { department: new RegExp(safeQuery, 'i') },
    ];
  }
  let userIds = null;
  if (skill) {
    if (!showSkills) return res.json({ items: [], page, limit, total: 0, pages: 0 });
    filter['sectionVisibility.skills'] = { $ne: false };
    const matches = await PortfolioItem.find({ type: 'skill', isPublic: true, 'payload.name': new RegExp(skill.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') }).distinct('userId');
    userIds = matches;
    filter.userId = { $in: userIds };
  }
  const [profiles, total] = await Promise.all([
    StudentProfile.find(filter).sort({ updatedAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    StudentProfile.countDocuments(filter),
  ]);
  const users = await User.find({ _id: { $in: profiles.map((profile) => profile.userId) }, isActive: true }).select('name').lean();
  const names = new Map(users.map((user) => [String(user._id), user.name]));
  const items = await Promise.all(profiles.map(async (profile) => ({
    name: names.get(String(profile.userId)) || 'Student',
    slug: profile.slug,
    headline: profile.headline,
    college: profile.college,
    department: profile.department,
    graduationYear: profile.graduationYear,
    skills: showSkills && (profile.sectionVisibility instanceof Map
      ? profile.sectionVisibility.get('skills') !== false
      : profile.sectionVisibility?.skills !== false)
      ? (await PortfolioItem.find({ userId: profile.userId, type: 'skill', isPublic: true }).select('payload.name').limit(12).lean()).map((item) => item.payload.name)
      : [],
  })));
  return res.json({ items, page, limit, total, pages: Math.ceil(total / limit) });
}

module.exports = { search };
