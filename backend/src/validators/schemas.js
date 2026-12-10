const Joi = require('joi');

const localizedPayload = Joi.object().min(1).max(100).unknown(true);

const schemas = {
  register: Joi.object({
    name: Joi.string().trim().min(2).max(120).required(),
    email: Joi.string().trim().email().max(254).required(),
    password: Joi.string().min(8).max(128).required(),
    onboardingCode: Joi.string().trim().pattern(/^[A-Za-z0-9_-]{10,64}$/).optional(),
  }),
  login: Joi.object({
    email: Joi.string().trim().email().max(254).required(),
    password: Joi.string().min(1).max(128).required(),
    onboardingCode: Joi.string().trim().pattern(/^[A-Za-z0-9_-]{10,64}$/).optional(),
  }),
  profile: Joi.object({
    slug: Joi.string().trim().lowercase().pattern(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).min(3).max(60),
    headline: Joi.string().max(180).allow(''),
    about: Joi.string().max(5000).allow(''),
    college: Joi.string().max(200).allow(''),
    degree: Joi.string().max(150).allow(''),
    department: Joi.string().max(150).allow(''),
    graduationYear: Joi.number().integer().min(1900).max(2200).allow(null),
    location: Joi.string().max(200).allow(''),
    careerObjective: Joi.string().max(3000).allow(''),
    phone: Joi.string().max(40).allow(''),
    gender: Joi.string().valid('', 'female', 'male', 'non-binary', 'prefer-not-to-say'),
    dateOfBirth: Joi.date().iso().allow(null),
    rollNumber: Joi.string().trim().max(50).allow(''),
    yearOfStudy: Joi.string().trim().max(50).allow(''),
    cgpa: Joi.number().min(0).max(10).allow(null),
    languages: Joi.array().items(Joi.string().trim().max(40)).max(20).unique(),
    batchTag: Joi.string().trim().max(80).allow(''),
    emailPublic: Joi.boolean(),
    phonePublic: Joi.boolean(),
    leaderboardParticipate: Joi.boolean(),
    sectionVisibility: Joi.object().pattern(/^[a-zA-Z][a-zA-Z0-9_-]{0,49}$/, Joi.boolean()).max(50),
    theme: Joi.object({
      layout: Joi.string().trim().min(1).max(50),
      sectionOrder: Joi.array().items(Joi.string().trim().min(1).max(50)).max(30),
      qrVersion: Joi.number().integer().min(1).max(100000),
      primaryColor: Joi.string().pattern(/^#[0-9a-fA-F]{6}$/),
      secondaryColor: Joi.string().pattern(/^#[0-9a-fA-F]{6}$/),
      backgroundColor: Joi.string().pattern(/^#[0-9a-fA-F]{6}$/),
      gradientStart: Joi.string().pattern(/^#[0-9a-fA-F]{6}$/),
      gradientEnd: Joi.string().pattern(/^#[0-9a-fA-F]{6}$/),
      font: Joi.string().trim().max(50),
      animationEnabled: Joi.boolean(),
    }).min(1),
    brandKit: Joi.object({
      monogram: Joi.string().trim().max(5).allow(''),
      logoUrl: Joi.string().uri({ scheme: ['http', 'https'] }).max(2048).allow(''),
      profileImageUrl: Joi.alternatives().try(
        Joi.string().uri({ scheme: ['http', 'https'] }).max(2048),
        Joi.string().pattern(/^\/api\/media\/profile\/[a-f0-9-]{36}\.(?:png|jpg|webp)$/i).max(2048),
      ).allow(''),
      bannerUrl: Joi.string().uri({ scheme: ['http', 'https'] }).max(2048).allow(''),
      accentColor: Joi.string().pattern(/^#[0-9a-fA-F]{6}$/),
      secondaryColor: Joi.string().pattern(/^#[0-9a-fA-F]{6}$/),
    }).min(1),
    translations: Joi.object({
      en: Joi.object({
        headline: Joi.string().max(180).allow(''),
        about: Joi.string().max(5000).allow(''),
        careerObjective: Joi.string().max(3000).allow(''),
        metaTitle: Joi.string().max(180).allow(''),
        metaDescription: Joi.string().max(300).allow(''),
      }).min(1),
      te: Joi.object({
        headline: Joi.string().max(180).allow(''),
        about: Joi.string().max(5000).allow(''),
        careerObjective: Joi.string().max(3000).allow(''),
        metaTitle: Joi.string().max(180).allow(''),
        metaDescription: Joi.string().max(300).allow(''),
      }).min(1),
      hi: Joi.object({
        headline: Joi.string().max(180).allow(''),
        about: Joi.string().max(5000).allow(''),
        careerObjective: Joi.string().max(3000).allow(''),
        metaTitle: Joi.string().max(180).allow(''),
        metaDescription: Joi.string().max(300).allow(''),
      }).min(1),
    }).max(3),
  }).min(1),
  item: Joi.object({
    payload: localizedPayload.required(),
    isPublic: Joi.boolean().default(true),
  }),
  discovery: Joi.object({
    q: Joi.string().trim().max(100).allow(''),
    college: Joi.string().trim().max(200).allow(''),
    department: Joi.string().trim().max(150).allow(''),
    graduationYear: Joi.number().integer().min(1900).max(2200),
    skill: Joi.string().trim().max(100).allow(''),
    technology: Joi.string().trim().max(100).allow(''),
    category: Joi.string().trim().max(120).allow(''),
    sort: Joi.string().valid('relevant', 'recent').default('relevant'),
    page: Joi.number().integer().min(1).default(1),
    limit: Joi.number().integer().min(1).max(50).default(12),
  }),
  userStatus: Joi.object({ isActive: Joi.boolean().required() }),
  adminStudent: Joi.object({
    name: Joi.string().trim().min(2).max(120).required(),
    email: Joi.string().trim().email().max(254).required(),
    password: Joi.string().min(12).max(128).required(),
  }),
  academicRecord: Joi.object({
    department: Joi.string().trim().max(150).allow('').default(''),
    course: Joi.string().trim().max(150).allow('').default(''),
    year: Joi.string().trim().max(50).allow('').default(''),
    batch: Joi.string().trim().max(80).allow('').default(''),
    semester: Joi.string().trim().max(50).allow('').default(''),
  }).min(1),
  duplicateReview: Joi.object({
    status: Joi.string().valid('confirmed_duplicate', 'not_duplicate').required(),
    notes: Joi.string().trim().max(500).allow('').default(''),
  }),
  submissionReview: Joi.object({
    decision: Joi.string().valid('approved', 'rejected').required(),
    reason: Joi.string().trim().max(500).when('decision', {
      is: 'rejected',
      then: Joi.string().min(5).required(),
      otherwise: Joi.string().allow('').default(''),
    }),
  }),
  forgotPassword: Joi.object({
    email: Joi.string().trim().email().max(254).required(),
  }),
  resetPassword: Joi.object({
    token: Joi.string().trim().min(30).max(100).required(),
    password: Joi.string().min(8).max(128).required(),
  }),
  resumeVisibility: Joi.object({ isPublic: Joi.boolean().required() }),
  resumeBuilder: Joi.object({
    template: Joi.string().valid('classic', 'modern', 'compact').required(),
    summary: Joi.string().trim().max(3000).allow('').required(),
    sectionOrder: Joi.array().items(
      Joi.string().valid('profile', 'contact', 'education', 'experience', 'skills', 'projects', 'certifications', 'achievements'),
    ).min(1).max(8).unique().required(),
    hiddenSections: Joi.array().items(
      Joi.string().valid('profile', 'contact', 'education', 'experience', 'skills', 'projects', 'certifications', 'achievements'),
    ).max(8).unique().required(),
  }),
  assessment: Joi.object({
    title: Joi.string().trim().min(2).max(180).required(),
    description: Joi.string().trim().max(4000).allow('').default(''),
    durationMinutes: Joi.number().integer().min(1).max(240).required(),
    passingScore: Joi.number().integer().min(0).max(100).required(),
    questions: Joi.array().items(Joi.object({
      prompt: Joi.string().trim().min(2).max(1200).required(),
      options: Joi.array().items(Joi.string().trim().min(1).max(300)).min(2).max(6).unique().required(),
      correctOption: Joi.number().integer().min(0).max(5).required(),
      skill: Joi.string().trim().max(120).allow('').default(''),
    })).min(1).max(100).required(),
    assignToAll: Joi.boolean().required(),
    assignedStudentIds: Joi.array().items(Joi.string().pattern(/^[a-f0-9]{24}$/i)).max(5000).unique().default([]),
    isActive: Joi.boolean().required(),
  }),
  assessmentAnswer: Joi.object({
    questionId: Joi.string().pattern(/^[a-f0-9]{24}$/i).required(),
    selectedOption: Joi.number().integer().min(0).max(5).required(),
  }),
  aiWriter: Joi.object({
    task: Joi.string().valid(
      'about',
      'professional-headline',
      'project-description',
      'resume-summary',
      'skills-summary',
      'career-description',
    ).required(),
    tone: Joi.string().valid('professional', 'friendly', 'concise').default('professional'),
    context: Joi.object().pattern(
      /^[a-zA-Z][a-zA-Z0-9 _-]{0,39}$/,
      Joi.alternatives().try(
        Joi.string().trim().max(800).allow(''),
        Joi.array().items(Joi.string().trim().max(100)).max(12),
      ),
    ).max(10).unknown(false).custom((value, helpers) => (
      Buffer.byteLength(JSON.stringify(value), 'utf8') <= 5000
        ? value
        : helpers.error('object.maxBytes')
    )).messages({
      'object.maxBytes': 'AI writing context must be no larger than 5 KB.',
    }).required(),
  }),
  skillVerificationReview: Joi.object({
    decision: Joi.string().valid('verified', 'rejected').required(),
    note: Joi.string().trim().max(500).when('decision', {
      is: 'rejected',
      then: Joi.string().min(5).required(),
      otherwise: Joi.string().allow('').default(''),
    }),
  }),
};

function validate(schema, source = 'body') {
  return (req, res, next) => {
    const { error, value } = schema.validate(req[source], { abortEarly: false, stripUnknown: true, convert: true });
    if (error) return res.status(400).json({ message: error.details.map((item) => item.message).join('; ') });
    req[source] = value;
    return next();
  };
}

module.exports = { schemas, validate };
