const StudentProfile = require('../models/StudentProfile');
const PortfolioItem = require('../models/PortfolioItem');
const User = require('../models/User');
const PlatformConfig = require('../models/PlatformConfig');

const itemSections = {
  skill: 'skills',
  project: 'projects',
  education: 'education',
  certification: 'certifications',
  experience: 'experience',
  internship: 'internships',
  fellowship: 'fellowships',
  achievement: 'achievements',
  'social-link': 'social-links',
  'career-preference': 'career-preferences',
  blog: 'blog',
  testimonial: 'testimonials',
  learning: 'learning-journey',
};

const detailTypes = ['skill', 'project', 'education', 'certification', 'achievement'];
const detailKeys = {
  skill: 'skills',
  project: 'projects',
  education: 'education',
  certification: 'certifications',
  achievement: 'achievements',
};
const talentCategoryPatterns = {
  developers: /\b(developer|development|full[\s-]?stack|frontend|front[\s-]?end|backend|back[\s-]?end|software|web|mobile|programming|react|node|javascript|typescript|python|java|express|mern)\b/i,
  designers: /\b(designer|design|ui\/?ux|ux|ui|figma|visual|graphic|product)\b/i,
  'ai-ml': /\b(ai|ml|nlp)\b|machine[\s-]?learning|artificial[\s-]?intelligence|deep[\s-]?learning|data[\s-]?science|computer[\s-]?vision/i,
};

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function getDiscoveryCategories(config) {
  const categories = config?.categories || new PlatformConfig().categories;
  const options = [
    { id: 'developers', label: 'Developers', group: 'talent' },
    { id: 'designers', label: 'Designers', group: 'talent' },
    { id: 'ai-ml', label: 'AI / ML', group: 'talent' },
  ];
  const configured = [
    ...(categories.skills || []).map((label) => ({ id: `skill:${label}`, label, group: 'skills' })),
    ...(categories.projects || []).map((label) => ({ id: `project:${label}`, label, group: 'projects' })),
  ];
  const seen = new Set(options.map((option) => option.id));
  for (const option of configured) {
    if (option.label && !seen.has(option.id)) {
      seen.add(option.id);
      options.push(option);
    }
  }
  return options;
}

function appendFilter(filter, condition) {
  if (!filter.$and) filter.$and = [];
  filter.$and.push(condition);
}

function categoryItemFilter(category) {
  if (talentCategoryPatterns[category]) {
    const pattern = talentCategoryPatterns[category];
    return {
      type: { $in: ['skill', 'project'] },
      $or: [
        { 'payload.name': pattern },
        { 'payload.title': pattern },
        { 'payload.category': pattern },
        { 'payload.technologies': pattern },
      ],
    };
  }
  const [scope, ...valueParts] = category.split(':');
  const value = valueParts.join(':') || scope;
  const exactCategory = new RegExp(`^${escapeRegex(value)}$`, 'i');
  if (scope === 'skill' || scope === 'project') {
    return { type: scope, 'payload.category': exactCategory };
  }
  return {
    type: { $in: ['skill', 'project'] },
    'payload.category': exactCategory,
  };
}

function getSectionVisibility(profile) {
  if (profile.sectionVisibility instanceof Map) return Object.fromEntries(profile.sectionVisibility);
  return profile.sectionVisibility || {};
}

function isSectionVisible(profile, type, enabledSections) {
  const section = itemSections[type];
  return section && enabledSections.includes(section) && getSectionVisibility(profile)[section] !== false;
}

function toDiscoveryItem(type, item) {
  if (type === 'skill') return item.name;
  if (type === 'project') return {
    title: item.title,
    description: item.description,
    category: item.category,
    technologies: item.technologies || [],
  };
  if (type === 'education') return {
    institution: item.institution,
    degree: item.degree,
    department: item.department,
    startYear: item.startYear,
    endYear: item.endYear,
    description: item.description,
  };
  if (type === 'certification') return {
    name: item.name,
    issuer: item.issuer,
    category: item.category,
    issueDate: item.issueDate,
  };
  return {
    title: item.title,
    type: item.achievementType,
    organization: item.organization,
    date: item.date,
    description: item.description,
  };
}

async function getPublicDetails(profiles, enabledSections) {
  const uniqueProfiles = [...new Map(profiles.map((profile) => [String(profile.userId), profile])).values()];
  if (!uniqueProfiles.length) return new Map();
  const publicTypes = detailTypes.filter((type) => enabledSections.includes(itemSections[type]));
  if (!publicTypes.length) return new Map();
  const rows = await PortfolioItem.aggregate([
    {
      $match: {
        userId: { $in: uniqueProfiles.map((profile) => profile.userId) },
        type: { $in: publicTypes },
        isPublic: true,
      },
    },
    { $sort: { createdAt: -1, _id: 1 } },
    {
      $project: {
        _id: 0,
        userId: 1,
        type: 1,
        createdAt: 1,
        name: '$payload.name',
        title: '$payload.title',
        category: '$payload.category',
        level: '$payload.level',
        description: '$payload.description',
        technologies: '$payload.technologies',
        institution: '$payload.institution',
        degree: '$payload.degree',
        department: '$payload.department',
        startYear: '$payload.startYear',
        endYear: '$payload.endYear',
        issuer: '$payload.issuer',
        issueDate: '$payload.issueDate',
        organization: '$payload.organization',
        achievementType: '$payload.type',
        date: '$payload.date',
      },
    },
    {
      $group: {
        _id: { userId: '$userId', type: '$type' },
        items: { $push: '$$ROOT' },
      },
    },
    {
      $project: {
        _id: 0,
        userId: '$_id.userId',
        type: '$_id.type',
        items: {
          $slice: [
            '$items',
            { $cond: [{ $eq: ['$_id.type', 'skill'] }, 8, 2] },
          ],
        },
      },
    },
  ]);
  const details = new Map(uniqueProfiles.map((profile) => [
    String(profile.userId),
    { skills: [], projects: [], education: [], certifications: [], achievements: [] },
  ]));
  for (const row of rows) {
    const profile = uniqueProfiles.find((candidate) => String(candidate.userId) === String(row.userId));
    if (!profile || !isSectionVisible(profile, row.type, enabledSections)) continue;
    const destination = detailKeys[row.type];
    details.get(String(row.userId))[destination] = row.items.map((item) => toDiscoveryItem(row.type, item));
  }
  return details;
}

function toPublicStudent(profile, details) {
  const publishedAt = profile.approvedAt || profile.updatedAt;
  return {
    name: profile.publicUser.name,
    slug: profile.slug,
    headline: profile.headline,
    college: profile.college,
    degree: profile.degree,
    department: profile.department,
    graduationYear: profile.graduationYear,
    profileImageUrl: profile.brandKit?.profileImageUrl || '',
    publishedAt,
    skills: details.skills,
    projects: details.projects,
    education: details.education,
    certifications: details.certifications,
    achievements: details.achievements,
  };
}

async function search(req, res) {
  const {
    q, college, department, graduationYear, skill, technology, category,
    sort = 'relevant', page = 1, limit = 12,
  } = req.query;
  const config = await PlatformConfig.findOne({ key: 'platform' }).select('sections categories').lean();
  const enabledSections = config?.sections || new PlatformConfig().sections;
  const categories = getDiscoveryCategories(config);
  const publicTypes = Object.keys(itemSections).filter((type) => enabledSections.includes(itemSections[type]));
  const filter = { isPublished: true, approvalStatus: 'approved' };
  if (college) filter.college = new RegExp(escapeRegex(college), 'i');
  if (department) filter.department = new RegExp(escapeRegex(department), 'i');
  if (graduationYear) filter.graduationYear = graduationYear;
  if (q) {
    const safeQuery = escapeRegex(q);
    const nameMatches = await User.find({ name: new RegExp(safeQuery, 'i'), isActive: true }).distinct('_id');
    filter.$or = [
      { userId: { $in: nameMatches } },
      { headline: new RegExp(safeQuery, 'i') },
      { college: new RegExp(safeQuery, 'i') },
      { department: new RegExp(safeQuery, 'i') },
    ];
  }
  if (skill) {
    if (!enabledSections.includes('skills')) {
      return res.json({ items: [], featured: [], recent: [], categories, page, limit, total: 0, pages: 0 });
    }
    const matches = await PortfolioItem.find({
      type: 'skill',
      isPublic: true,
      'payload.name': new RegExp(escapeRegex(skill), 'i'),
    }).distinct('userId');
    appendFilter(filter, { userId: { $in: matches }, 'sectionVisibility.skills': { $ne: false } });
  }
  if (technology) {
    if (!enabledSections.includes('projects')) {
      return res.json({ items: [], featured: [], recent: [], categories, page, limit, total: 0, pages: 0 });
    }
    const matches = await PortfolioItem.find({
      type: 'project',
      isPublic: true,
      'payload.technologies': new RegExp(escapeRegex(technology), 'i'),
    }).distinct('userId');
    appendFilter(filter, { userId: { $in: matches }, 'sectionVisibility.projects': { $ne: false } });
  }
  if (category) {
    const categoryQuery = categoryItemFilter(category);
    const matchingSections = [];
    if (enabledSections.includes('skills') && (!categoryQuery.type || categoryQuery.type === 'skill' || Array.isArray(categoryQuery.type.$in) && categoryQuery.type.$in.includes('skill'))) {
      const skillMatches = await PortfolioItem.find({ ...categoryQuery, type: 'skill', isPublic: true }).distinct('userId');
      matchingSections.push({ userId: { $in: skillMatches }, 'sectionVisibility.skills': { $ne: false } });
    }
    if (enabledSections.includes('projects') && (!categoryQuery.type || categoryQuery.type === 'project' || Array.isArray(categoryQuery.type.$in) && categoryQuery.type.$in.includes('project'))) {
      const projectMatches = await PortfolioItem.find({ ...categoryQuery, type: 'project', isPublic: true }).distinct('userId');
      matchingSections.push({ userId: { $in: projectMatches }, 'sectionVisibility.projects': { $ne: false } });
    }
    if (!matchingSections.length) {
      return res.json({ items: [], featured: [], recent: [], categories, page, limit, total: 0, pages: 0 });
    }
    appendFilter(filter, { $or: matchingSections });
  }

  const visibilityBranches = publicTypes.map((type) => ({
    case: { $eq: ['$type', type] },
    then: { $ne: [{ $ifNull: [`$$visibility.${itemSections[type]}`, true] }, false] },
  }));
  const publicItemLookup = {
    $lookup: {
      from: PortfolioItem.collection.name,
      let: { ownerId: '$userId', visibility: { $ifNull: ['$sectionVisibility', {}] } },
      pipeline: [
        {
          $match: {
            $expr: {
              $and: [
                { $eq: ['$userId', '$$ownerId'] },
                { $eq: ['$isPublic', true] },
                { $in: ['$type', publicTypes] },
                { $switch: { branches: visibilityBranches, default: false } },
                { $or: [{ $ne: ['$type', 'blog'] }, { $eq: ['$payload.status', 'published'] }] },
              ],
            },
          },
        },
        {
          $group: {
            _id: null,
            projectCount: { $sum: { $cond: [{ $eq: ['$type', 'project'] }, 1, 0] } },
            skillCount: { $sum: { $cond: [{ $eq: ['$type', 'skill'] }, 1, 0] } },
            educationCount: { $sum: { $cond: [{ $eq: ['$type', 'education'] }, 1, 0] } },
            certificationCount: { $sum: { $cond: [{ $eq: ['$type', 'certification'] }, 1, 0] } },
            achievementCount: { $sum: { $cond: [{ $eq: ['$type', 'achievement'] }, 1, 0] } },
          },
        },
      ],
      as: 'publicCounts',
    },
  };
  const profileRelevanceScore = [
    ['projectCount', 4],
    ['skillCount', 2],
    ['educationCount', 1.5],
    ['certificationCount', 1.5],
    ['achievementCount', 1.5],
  ].map(([field, weight]) => ({
    $multiply: [{ $ifNull: [{ $arrayElemAt: [`$publicCounts.${field}`, 0] }, 0] }, weight],
  }));
  profileRelevanceScore.push(
    { $cond: [{ $ne: [{ $ifNull: ['$headline', ''] }, ''] }, 2, 0] },
    { $cond: [{ $ne: [{ $ifNull: ['$college', ''] }, ''] }, 1, 0] },
    { $cond: [{ $ne: [{ $ifNull: ['$degree', ''] }, ''] }, 1, 0] },
    { $cond: [{ $ne: [{ $ifNull: ['$department', ''] }, ''] }, 1, 0] },
    { $cond: [{ $ne: [{ $ifNull: ['$graduationYear', null] }, null] }, 1, 0] },
    { $cond: [{ $ne: [{ $ifNull: ['$brandKit.profileImageUrl', ''] }, ''] }, 1, 0] },
  );
  if (q) {
    const safeQuery = escapeRegex(q);
    profileRelevanceScore.push(
      { $cond: [{ $regexMatch: { input: { $ifNull: ['$publicUser.name', ''] }, regex: safeQuery, options: 'i' } }, 8, 0] },
      { $cond: [{ $regexMatch: { input: { $ifNull: ['$headline', ''] }, regex: safeQuery, options: 'i' } }, 4, 0] },
      { $cond: [{ $regexMatch: { input: { $ifNull: ['$college', ''] }, regex: safeQuery, options: 'i' } }, 2, 0] },
      { $cond: [{ $regexMatch: { input: { $ifNull: ['$department', ''] }, regex: safeQuery, options: 'i' } }, 1, 0] },
    );
  }

  const recentSort = { approvedAt: -1, updatedAt: -1, _id: 1 };
  const relevantSort = { relevanceScore: -1, approvedAt: -1, updatedAt: -1, _id: 1 };
  const [result] = await StudentProfile.aggregate([
    { $match: filter },
    {
      $lookup: {
        from: User.collection.name,
        let: { ownerId: '$userId' },
        pipeline: [
          { $match: { $expr: { $and: [{ $eq: ['$_id', '$$ownerId'] }, { $eq: ['$isActive', true] }] } } },
          { $project: { name: 1 } },
        ],
        as: 'publicUser',
      },
    },
    { $unwind: '$publicUser' },
    publicItemLookup,
    { $addFields: { relevanceScore: { $add: profileRelevanceScore } } },
    {
      $facet: {
        items: [
          { $sort: sort === 'recent' ? recentSort : relevantSort },
          { $skip: (page - 1) * limit },
          { $limit: limit },
        ],
        featured: [
          { $match: { relevanceScore: { $gt: 0 } } },
          { $sort: relevantSort },
          { $limit: 3 },
        ],
        recent: [{ $sort: recentSort }, { $limit: 3 }],
        total: [{ $count: 'value' }],
      },
    },
  ]);

  const profiles = result || { items: [], featured: [], recent: [], total: [] };
  const allProfiles = [...profiles.items, ...profiles.featured, ...profiles.recent];
  const detailsByUser = await getPublicDetails(allProfiles, enabledSections);
  const serialize = (profile) => toPublicStudent(
    profile,
    detailsByUser.get(String(profile.userId)) || { skills: [], projects: [], education: [], certifications: [], achievements: [] },
  );
  const total = profiles.total[0]?.value || 0;
  return res.json({
    items: profiles.items.map(serialize),
    featured: profiles.featured.map(serialize),
    recent: profiles.recent.map(serialize),
    categories,
    page,
    limit,
    total,
    pages: Math.ceil(total / limit),
  });
}

module.exports = { search };
