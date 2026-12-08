const PortfolioItem = require('../models/PortfolioItem');
const PortfolioVisit = require('../models/PortfolioVisit');
const Resume = require('../models/Resume');
const StudentProfile = require('../models/StudentProfile');
const PlatformConfig = require('../models/PlatformConfig');
const Notification = require('../models/Notification');

async function overview(req, res) {
  const [totalProjects, totalSkills, totalVisitors, resume, profile, config, recentActivities] = await Promise.all([
    PortfolioItem.countDocuments({ userId: req.user.id, type: 'project' }),
    PortfolioItem.countDocuments({ userId: req.user.id, type: 'skill' }),
    PortfolioVisit.countDocuments({ ownerId: req.user.id }),
    Resume.findOne({ userId: req.user.id }).select('downloadCount').lean(),
    StudentProfile.findOne({ userId: req.user.id }).select('approvalStatus isPublished sectionVisibility').lean(),
    PlatformConfig.findOne({ key: 'platform' }).select('sections').lean(),
    Notification.find({ userId: req.user.id })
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
