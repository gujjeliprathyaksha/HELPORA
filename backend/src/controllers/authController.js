const jwt = require('jsonwebtoken');
const User = require('../models/User');
const StudentProfile = require('../models/StudentProfile');
const { slugify } = require('../utils/slug');

function issueToken(user) {
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 24) {
    throw new Error('JWT_SECRET must be set to a strong secret of at least 24 characters');
  }
  return jwt.sign({ sub: user.id, ver: user.authVersion || 0 }, process.env.JWT_SECRET, { expiresIn: '7d' });
}

async function availableSlug(name) {
  const base = slugify(name);
  let slug = base;
  for (let suffix = 2; await StudentProfile.exists({ slug }); suffix += 1) {
    slug = `${base}-${suffix}`;
  }
  return slug;
}

async function register(req, res, next) {
  try {
    const email = req.body.email.toLowerCase();
    if (await User.exists({ email })) return res.status(409).json({ message: 'An account with this email already exists' });
    const user = await User.create({ name: req.body.name, email, password: req.body.password });
    const slug = await availableSlug(user.name);
    const profile = await StudentProfile.create({ userId: user.id, slug, headline: '', emailPublic: false });
    return res.status(201).json({
      token: issueToken(user),
      user: { id: user.id, name: user.name, email: user.email, role: user.role },
      profile: { slug: profile.slug },
    });
  } catch (error) {
    return next(error);
  }
}

async function login(req, res, next) {
  try {
    const user = await User.findOne({ email: req.body.email.toLowerCase() }).select('+password');
    if (!user || !user.isActive || !(await user.comparePassword(req.body.password))) {
      return res.status(401).json({ message: 'Email or password is incorrect' });
    }
    return res.json({
      token: issueToken(user),
      user: { id: user.id, name: user.name, email: user.email, role: user.role },
    });
  } catch (error) {
    return next(error);
  }
}

async function me(req, res) {
  return res.json({ user: { id: req.user.id, name: req.user.name, email: req.user.email, role: req.user.role } });
}

module.exports = { login, me, register };
