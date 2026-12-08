const Joi = require('joi');

const localizedPayload = Joi.object().min(1).max(100).unknown(true);

const schemas = {
  register: Joi.object({
    name: Joi.string().trim().min(2).max(120).required(),
    email: Joi.string().trim().email().max(254).required(),
    password: Joi.string().min(8).max(128).required(),
  }),
  login: Joi.object({
    email: Joi.string().trim().email().max(254).required(),
    password: Joi.string().min(1).max(128).required(),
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
    emailPublic: Joi.boolean(),
    phonePublic: Joi.boolean(),
    sectionVisibility: Joi.object().pattern(/^[a-zA-Z][a-zA-Z0-9_-]{0,49}$/, Joi.boolean()).max(50),
    theme: Joi.object({
      layout: Joi.string().trim().min(1).max(50),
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
