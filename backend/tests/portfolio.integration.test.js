const request = require('supertest');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const fs = require('fs/promises');
const path = require('path');
const { MongoMemoryServer } = require('mongodb-memory-server');
const testResumeDirectory = path.resolve(__dirname, '../uploads/test-resumes');
process.env.RESUME_STORAGE_DIR = testResumeDirectory;
const app = require('../src/app');
const User = require('../src/models/User');
const AuditLog = require('../src/models/AuditLog');
const PasswordResetToken = require('../src/models/PasswordResetToken');
const Resume = require('../src/models/Resume');
const PlatformConfig = require('../src/models/PlatformConfig');

jest.setTimeout(30000);

describe('Helpora portfolio review, privacy, and ownership', () => {
  let database;
  let ownerToken;
  let otherToken;
  let adminToken;
  let ownerProfile;
  let ownerId;
  let projectId;

  beforeAll(async () => {
    process.env.JWT_SECRET = 'helpora-test-secret-that-is-long-enough';
    database = await MongoMemoryServer.create({ binary: { version: '7.0.24' } });
    await mongoose.connect(database.getUri());
    const [owner, other, admin] = await Promise.all([
      request(app).post('/api/auth/register').send({
        name: 'Owner Student',
        email: 'owner@example.com',
        password: 'owner-secure-password',
      }),
      request(app).post('/api/auth/register').send({
        name: 'Other Student',
        email: 'other@example.com',
        password: 'other-secure-password',
      }),
      User.create({
        name: 'Platform Admin',
        email: 'admin@example.com',
        password: 'admin-secure-password',
        role: 'admin',
      }),
    ]);
    ownerToken = owner.body.token;
    otherToken = other.body.token;
    adminToken = jwt.sign({ sub: admin.id }, process.env.JWT_SECRET, { expiresIn: '1h' });
    ownerProfile = owner.body.profile;
    ownerId = owner.body.user.id;
  });

  afterAll(async () => {
    await mongoose.disconnect();
    if (database) await database.stop();
    await fs.rm(testResumeDirectory, { recursive: true, force: true });
  });

  test('requires admin approval before public display and exposes public fields only', async () => {
    const created = await request(app)
      .post('/api/items/project')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ payload: { title: 'Public App', description: 'A project', category: 'web' }, isPublic: true })
      .expect(201);
    projectId = created.body.item.id;

    await request(app)
      .post('/api/items/project')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ payload: { title: 'Private Draft', description: 'Do not show' }, isPublic: false })
      .expect(201);

    await request(app)
      .patch('/api/profile')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        headline: 'Student developer',
        about: 'I build useful software.',
        phone: '+123456789',
        phonePublic: false,
        isPublished: true,
      })
      .expect(200);
    await request(app)
      .post('/api/resume')
      .set('Authorization', `Bearer ${ownerToken}`)
      .field('isPublic', 'true')
      .attach('resume', Buffer.from('%PDF-1.4\n% Helpora test file\n'), {
        filename: 'student-resume.pdf',
        contentType: 'application/pdf',
      })
      .expect(201);
    const originalResume = await Resume.findOne({ userId: ownerId }).select('storedName').lean();
    await request(app)
      .post('/api/resume')
      .set('Authorization', `Bearer ${ownerToken}`)
      .field('isPublic', 'true')
      .attach('resume', Buffer.from('%PDF-1.7\n% Replacement test file\n'), {
        filename: 'student-resume-v2.pdf',
        contentType: 'application/pdf',
      })
      .expect(201);
    await expect(fs.access(path.join(testResumeDirectory, originalResume.storedName)))
      .rejects.toMatchObject({ code: 'ENOENT' });
    await request(app)
      .get('/api/resume/download')
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200)
      .expect((response) => expect(response.body.toString()).toContain('%PDF-1.7'));

    const submitted = await request(app)
      .post('/api/profile/submit')
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(201);
    expect(submitted.body.submission.status).toBe('pending');
    await request(app).get(`/api/public/${ownerProfile.slug}`).expect(404);

    const queue = await request(app)
      .get('/api/admin/submissions')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(queue.body.submissions).toHaveLength(1);
    expect(queue.body.submissions[0].userId.email).toBe('owner@example.com');

    await request(app)
      .patch(`/api/admin/submissions/${submitted.body.submission._id}/review`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ decision: 'approved' })
      .expect(200);

    const publicResponse = await request(app).get(`/api/portfolio/${ownerProfile.slug}`).expect(200);
    expect(publicResponse.body.profile.items).toEqual([
      expect.objectContaining({ title: 'Public App', type: 'project' }),
    ]);
    expect(publicResponse.body.profile).not.toHaveProperty('phone');
    expect(publicResponse.body.profile).not.toHaveProperty('email');
    expect(publicResponse.body.profile.resume.originalName).toBe('student-resume-v2.pdf');
    await request(app)
      .get(`/api/public/${ownerProfile.slug}/resume`)
      .expect(200)
      .expect((response) => expect(response.body.toString()).toContain('%PDF-1.7'));
    const config = await PlatformConfig.findOne({ key: 'platform' })
      || await PlatformConfig.create({ key: 'platform' });
    const originalSections = [...config.sections];
    try {
      config.sections = originalSections.filter((section) => section !== 'projects' && section !== 'resume');
      await config.save();
      const hiddenProfile = await request(app).get(`/api/public/${ownerProfile.slug}`).expect(200);
      expect(hiddenProfile.body.profile.items).toHaveLength(0);
      expect(hiddenProfile.body.profile.resume).toBeNull();
      await request(app).get(`/api/public/${ownerProfile.slug}/resume`).expect(404);
    } finally {
      config.sections = originalSections;
      await config.save();
    }
    await request(app)
      .delete('/api/resume')
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);
  });

  test('student edits require reapproval and rejection feedback is delivered', async () => {
    await request(app)
      .patch(`/api/items/project/${projectId}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ payload: { title: 'Revised Public App', description: 'Updated work', category: 'web' }, isPublic: true })
      .expect(200);
    await request(app)
      .patch('/api/profile')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ about: 'Updated after publication.' })
      .expect(200);
    const privateProfile = await request(app)
      .get('/api/profile')
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);
    expect(privateProfile.body.profile.approvalStatus).toBe('draft');
    expect(privateProfile.body.profile.isPublished).toBe(false);
    await request(app).get(`/api/public/${ownerProfile.slug}`).expect(404);

    const submitted = await request(app)
      .post('/api/profile/submit')
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(201);
    await request(app)
      .patch(`/api/admin/submissions/${submitted.body.submission._id}/review`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ decision: 'rejected', reason: 'Add more project details.' })
      .expect(200);

    const history = await request(app)
      .get('/api/profile/submissions')
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);
    expect(history.body.submissions.map((item) => item.status)).toEqual(['rejected', 'approved']);
    const notices = await request(app)
      .get('/api/notifications')
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);
    expect(notices.body.notifications).toEqual(expect.arrayContaining([
      expect.objectContaining({ type: 'portfolio_rejected', message: expect.stringContaining('Add more project details.') }),
    ]));
    await request(app)
      .get('/api/notifications')
      .set('Authorization', `Bearer ${otherToken}`)
      .expect((response) => {
        expect(response.body.notifications).not.toEqual(expect.arrayContaining([
          expect.objectContaining({ type: 'portfolio_rejected' }),
        ]));
      });

    expect(await AuditLog.countDocuments({ action: 'portfolio_rejected' })).toBe(1);
  });

  test('a different student cannot read, modify, or remove another student item', async () => {
    await request(app).get('/api/items/project')
      .set('Authorization', `Bearer ${otherToken}`)
      .expect(200)
      .expect((response) => expect(response.body.items).toHaveLength(0));

    await request(app).patch(`/api/items/project/${projectId}`)
      .set('Authorization', `Bearer ${otherToken}`)
      .send({ payload: { title: 'Changed' } })
      .expect(404);

    await request(app).delete(`/api/items/project/${projectId}`)
      .set('Authorization', `Bearer ${otherToken}`)
      .expect(404);
  });

  test('student accounts cannot access admin review APIs', async () => {
    await request(app).get('/api/admin/overview')
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(403);
    await request(app).get(`/api/admin/users/${ownerId}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(403);
    await request(app).get('/api/admin/submissions')
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(403);
    const profile = await request(app)
      .get(`/api/admin/users/${ownerId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(profile.body.profile.about).toBe('Updated after publication.');
    expect(profile.body.student).not.toHaveProperty('password');
  });

  test('public platform config retains editable default categories', async () => {
    const response = await request(app).get('/api/config/public').expect(200);
    expect(response.body.categories.skills).toContain('Frontend');
    expect(response.body.sections).toContain('projects');
    expect(response.body.sections).toContain('fellowships');
  });

  test('password recovery requires mail configuration and one-time reset invalidates existing sessions', async () => {
    ['SMTP_HOST', 'SMTP_PORT', 'SMTP_USER', 'SMTP_PASSWORD', 'MAIL_FROM', 'CLIENT_URL'].forEach((key) => {
      delete process.env[key];
    });
    await request(app)
      .post('/api/auth/forgot-password')
      .send({ email: 'owner@example.com' })
      .expect(503);

    const rawToken = crypto.randomBytes(32).toString('base64url');
    const owner = await User.findOne({ email: 'owner@example.com' });
    await PasswordResetToken.create({
      userId: owner.id,
      tokenHash: crypto.createHash('sha256').update(rawToken).digest('hex'),
      expiresAt: new Date(Date.now() + 60_000),
    });
    await request(app)
      .post('/api/auth/reset-password')
      .send({ token: rawToken, password: 'owner-new-secure-password' })
      .expect(200);
    await request(app)
      .get('/api/profile')
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(401);
    const login = await request(app)
      .post('/api/auth/login')
      .send({ email: 'owner@example.com', password: 'owner-new-secure-password' })
      .expect(200);
    ownerToken = login.body.token;
    expect(await Resume.countDocuments({ userId: owner.id })).toBe(0);
    await request(app)
      .post('/api/auth/reset-password')
      .send({ token: rawToken, password: 'another-new-password' })
      .expect(400);
  });
});
