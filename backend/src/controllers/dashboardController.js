const PortfolioItem = require('../models/PortfolioItem');
const PortfolioVisit = require('../models/PortfolioVisit');
const Resume = require('../models/Resume');
const StudentProfile = require('../models/StudentProfile');
const PlatformConfig = require('../models/PlatformConfig');
const Notification = require('../models/Notification');
const { workspaceOwnerFilter } = require('../utils/workspace');

async function overview(req, res) {
  const ownerFilter = workspaceOwnerFilter(req.user);
  const [totalProjects, totalSkills, totalVisitors, resume, profile, config, recentActivities] = await Promise.all([
    PortfolioItem.countDocuments({ ...ownerFilter, type: 'project' }),
    PortfolioItem.countDocuments({ ...ownerFilter, type: 'skill' }),
    PortfolioVisit.countDocuments(workspaceOwnerFilter(req.user, 'ownerId')),
    Resume.findOne(ownerFilter).select('downloadCount').lean(),
    StudentProfile.findOne(ownerFilter).select('approvalStatus isPublished sectionVisibility').lean(),
    PlatformConfig.findOne({ key: 'platform' }).select('sections').lean(),
    Notification.find({ ...ownerFilter, recipientRole: 'student' })
      .select('type title message createdAt')
      .sort({ createdAt: -1 })
      .limit(6)
      .lean(),
  ]);
  const sections = config?.sections || new PlatformConfig().sections;
  const visibility = profile?.sectionVisibility || {};
  const canShowArticles = profile?.approvalStatus === 'approved'
    && profile.isPublished
    && sections.includes('blog')
    && visibility.blog !== false;
  const publishedArticles = canShowArticles
    ? await PortfolioItem.countDocuments({
      userId: req.user.id,
      ...(req.user.workspaceId ? { workspaceId: req.user.workspaceId } : {}),
      type: 'blog',
      isPublic: true,
      'payload.status': 'published',
    })
    : 0;
  return res.json({
    stats: {
      totalProjects,
      totalSkills,
      totalVisitors,
      resumeDownloads: resume?.downloadCount || 0,
      publishedArticles,
    },
    recentActivities,
  });
}

module.exports = { overview };
