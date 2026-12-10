const crypto = require('crypto');
const Joi = require('joi');
const OnboardingQR = require('../models/OnboardingQR');

const createSchema = Joi.object({
  label: Joi.string().trim().min(2).max(120).required(),
  batchTag: Joi.string().trim().max(80).allow('').default(''),
  expiresAt: Joi.date().iso().allow(null).default(null),
  isActive: Joi.boolean().default(true),
});

function randomCode() {
  return crypto.randomBytes(12).toString('base64url');
}

async function createQR(req, res) {
  const { error, value } = createSchema.validate(req.body, { abortEarly: false, stripUnknown: true, convert: true });
  if (error) return res.status(400).json({ message: error.details.map((item) => item.message).join('; ') });
  let code;
  for (let attempt = 0; attempt < 5; attempt += 1) {
    code = randomCode();
    try {
      const qr = await OnboardingQR.create({ ...value, code, createdBy: req.user.id });
      return res.status(201).json({ qr });
    } catch (createError) {
      if (createError?.code !== 11000) throw createError;
    }
  }
  return res.status(500).json({ message: 'Could not allocate a unique onboarding code' });
}

async function listQR(req, res) {
  const items = await OnboardingQR.find({}).sort({ createdAt: -1 }).lean();
  return res.json({ onboardingQRs: items });
}

async function validateQR(req, res) {
  const code = String(req.params.code || '').trim();
  const qr = await OnboardingQR.findOne({ code });
  if (!qr) return res.status(404).json({ message: 'This onboarding QR is invalid' });
  if (!qr.isActive) return res.status(410).json({ message: 'This onboarding QR has been deactivated' });
  if (qr.expiresAt && qr.expiresAt.getTime() < Date.now()) return res.status(410).json({ message: 'This onboarding QR has expired' });
  qr.scanCount += 1;
  await qr.save().catch(() => {});
  return res.json({
    onboarding: {
      code: qr.code,
      label: qr.label,
      batchTag: qr.batchTag,
      expiresAt: qr.expiresAt,
    },
  });
}

async function toggleQR(req, res) {
  const qr = await OnboardingQR.findById(req.params.id);
  if (!qr) return res.status(404).json({ message: 'Onboarding QR not found' });
  qr.isActive = typeof req.body.isActive === 'boolean' ? req.body.isActive : !qr.isActive;
  await qr.save();
  return res.json({ qr });
}

async function deleteQR(req, res) {
  const qr = await OnboardingQR.findByIdAndDelete(req.params.id);
  if (!qr) return res.status(404).json({ message: 'Onboarding QR not found' });
  return res.json({ deleted: true });
}

module.exports = { createQR, listQR, validateQR, toggleQR, deleteQR };
