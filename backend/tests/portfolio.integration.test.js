const request = require('supertest');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const fs = require('fs/promises');
const path = require('path');
const http = require('http');
const { MongoMemoryServer } = require('mongodb-memory-server');
const testResumeDirectory = path.resolve(__dirname, '../uploads/test-resumes');
const testProfileImageDirectory = path.resolve(__dirname, '../uploads/test-profile-images');
process.env.RESUME_STORAGE_DIR = testResumeDirectory;
process.env.PROFILE_IMAGE_STORAGE_DIR = testProfileImageDirectory;
const app = require('../src/app');
const User = require('../src/models/User');
const AuditLog = require('../src/models/AuditLog');
const PasswordResetToken = require('../src/models/PasswordResetToken');
const Resume = require('../src/models/Resume');
const PlatformConfig = require('../src/models/PlatformConfig');
const PortfolioSubmission = require('../src/models/PortfolioSubmission');
const Notification = require('../src/models/Notification');
const StudentProfile = require('../src/models/StudentProfile');
const AssessmentAttempt = require('../src/models/AssessmentAttempt');
const AuthEvent = require('../src/models/AuthEvent');

jest.setTimeout(30000);

describe('Helpora portfolio review, privacy, and ownership', () => {
  let database;
  let ownerToken;
  let otherToken;
  let adminToken;
  let platformOwnerToken;
  let scopedAdminToken;
  let scopedAdminId;
  let ownerProfile;
  let ownerId;
  let otherId;
  let projectId;
  const originalClientUrl = process.env.CLIENT_URL;

  beforeAll(async () => {
    process.env.JWT_SECRET = 'helpora-test-secret-that-is-long-enough';
    if (!process.env.CLIENT_URL) process.env.CLIENT_URL = 'https://portfolio.example.test';
    database = await MongoMemoryServer.create({ binary: { version: '7.0.24' } });
    await mongoose.connect(database.getUri());
    const [owner, other, admin, platformOwner, scopedAdmin] = await Promise.all([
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
      User.create({
        name: 'Platform Owner',
        email: 'owner-role@example.com',
        password: 'platform-owner-secure-password',
        role: 'admin',
        isPlatformOwner: true,
        permissions: [],
      }),
      User.create({
        name: 'Scoped Admin',
        email: 'scoped-admin@example.com',
        password: 'scoped-admin-secure-password',
        role: 'admin',
        permissions: ['audit:read'],
      }),
    ]);
    ownerToken = owner.body.token;
    otherToken = other.body.token;
    adminToken = jwt.sign({ sub: admin.id }, process.env.JWT_SECRET, { expiresIn: '1h' });
    ownerProfile = owner.body.profile;
    ownerId = owner.body.user.id;
    otherId = other.body.user.id;
    platformOwnerToken = jwt.sign({ sub: platformOwner.id }, process.env.JWT_SECRET, { expiresIn: '1h' });
    scopedAdminToken = jwt.sign({ sub: scopedAdmin.id }, process.env.JWT_SECRET, { expiresIn: '1h' });
    scopedAdminId = scopedAdmin.id;
  });

  test('legacy owner accounts authenticate as platform-owner admins', async () => {
    const { insertedId } = await User.collection.insertOne({
      name: 'Legacy Owner',
      email: 'legacy-owner@example.com',
      password: 'legacy-password-hash',
      role: 'owner',
      isActive: true,
      authVersion: 0,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    const legacyOwnerToken = jwt.sign({ sub: insertedId }, process.env.JWT_SECRET, { expiresIn: '1h' });
    const response = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${legacyOwnerToken}`)
      .expect(200);
    expect(response.body.user).toMatchObject({ role: 'admin', isPlatformOwner: true });
    expect(User.schema.path('role').enumValues).toEqual(['student', 'admin']);
  });

  test('registration name matches are reviewable without merging accounts', async () => {
    const first = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Taylor Student', email: 'taylor.one@example.com', password: 'taylor-first-secure-password' })
      .expect(201);
    const second = await request(app)
      .post('/api/auth/register')
      .send({ name: 'taylor student', email: 'taylor.two@example.com', password: 'taylor-second-secure-password' })
      .expect(201);
    const queue = await request(app)
      .get('/api/admin/duplicate-students')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(queue.body.candidates).toHaveLength(1);
    const candidate = queue.body.candidates[0];
    expect(candidate.studentIds.map((student) => student._id)).toEqual(expect.arrayContaining([
      first.body.user.id,
      second.body.user.id,
    ]));
    await request(app)
      .patch(`/api/admin/duplicate-students/${candidate._id}`)
      .set('Authorization', `Bearer ${scopedAdminToken}`)
      .send({ status: 'not_duplicate' })
      .expect(403);
    await request(app)
      .patch(`/api/admin/duplicate-students/${candidate._id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'not_duplicate', notes: 'Same name; separate students.' })
      .expect(200)
      .expect((response) => expect(response.body.candidate).toMatchObject({
        status: 'not_duplicate',
        reviewNotes: 'Same name; separate students.',
      }));
    expect(await User.countDocuments({ _id: { $in: [first.body.user.id, second.body.user.id] }, role: 'student', isActive: true })).toBe(2);
    expect(await AuditLog.exists({ action: 'student_duplicate_dismissed', targetId: candidate._id })).toBeTruthy();
  });

  afterAll(async () => {
    await mongoose.disconnect();
    if (database) await database.stop();
    if (!originalClientUrl) delete process.env.CLIENT_URL;
    await Promise.all([
      fs.rm(testResumeDirectory, { recursive: true, force: true }),
      fs.rm(testProfileImageDirectory, { recursive: true, force: true }),
    ]);
  });

  test('requires admin approval before public display and exposes public fields only', async () => {
    const created = await request(app)
      .post('/api/items/project')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ payload: { title: 'Public App', description: 'A project', problem: 'Fragmented information', solution: 'A shared workspace', architecture: 'React and Express', architectureNodes: [{ id: 'frontend', label: 'React UI', category: 'frontend' }, { id: 'api', label: 'Express API', category: 'backend' }, { id: 'database', label: 'MongoDB', category: 'database' }], architectureEdges: [{ from: 'frontend', to: 'api', label: 'REST' }, { from: 'api', to: 'database', label: 'Mongoose' }], translations: { te: { title: 'పబ్లిక్ యాప్', description: 'ఒక ప్రాజెక్ట్' } }, results: 'Faster collaboration', category: 'web' }, isPublic: true })
      .expect(201);
    projectId = created.body.item.id;

    await request(app)
      .post('/api/items/blog')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ payload: { title: 'Private draft', content: 'Not ready for readers', status: 'draft' }, isPublic: true })
      .expect(201);
    await request(app)
      .post('/api/items/blog')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ payload: { title: 'Published article', content: 'A useful engineering lesson.', excerpt: 'A short lesson', tags: ['engineering'], status: 'published' }, isPublic: true })
      .expect(201);
    await request(app)
      .post('/api/items/testimonial')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ payload: { name: 'Mentor Name', role: 'Engineering Lead', quote: 'A thoughtful collaborator.' }, isPublic: true })
      .expect(201);
    await request(app)
      .post('/api/items/learning')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ payload: { title: 'Systems design', skill: 'Architecture', goal: 'Design reliable services', milestone: 'First design review', activity: 'Practiced capacity planning', progress: 70, practicedAt: '2026-12-08' }, isPublic: true })
      .expect(201);

    await request(app)
      .post('/api/items/project')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ payload: { title: 'Private Draft', description: 'Do not show' }, isPublic: false })
      .expect(201);
    await request(app)
      .post('/api/items/project')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ payload: { title: 'Invalid Architecture', architectureNodes: [{ id: 'frontend', label: 'UI', category: 'frontend' }], architectureEdges: [{ from: 'frontend', to: 'missing' }] } })
      .expect(400);

    await request(app)
      .patch('/api/profile')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        headline: 'Student developer',
        about: 'I build useful software.',
        phone: '+123456789',
        phonePublic: false,
        isPublished: true,
        translations: { te: { headline: 'విద్యార్థి డెవలపర్', about: 'నేను ఉపయోగకరమైన సాఫ్ట్‌వేర్ నిర్మిస్తాను.', metaTitle: 'పోర్ట్‌ఫోలియో' } },
        theme: { primaryColor: '#7c3aed', secondaryColor: '#2563eb', gradientStart: '#6d28d9', gradientEnd: '#1d4ed8', animationEnabled: false },
        brandKit: { monogram: 'OS', accentColor: '#7c3aed', secondaryColor: '#2563eb' },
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
    const controlNotifications = await request(app)
      .get('/api/admin/control/notifications?limit=20')
      .set('Authorization', `Bearer ${platformOwnerToken}`)
      .expect(200);
    expect(controlNotifications.body.notifications).toEqual(expect.arrayContaining([
      expect.objectContaining({ type: 'portfolio_approved', severity: 'info' }),
    ]));
    const publicResponse = await request(app).get(`/api/portfolio/${ownerProfile.slug}`).expect(200);
    expect(publicResponse.body.profile.items).toEqual(expect.arrayContaining([
      expect.objectContaining({ title: 'Public App', type: 'project', problem: 'Fragmented information', architectureNodes: expect.arrayContaining([expect.objectContaining({ id: 'frontend' })]) }),
      expect.objectContaining({ title: 'Published article', type: 'blog', status: 'published' }),
      expect.objectContaining({ name: 'Mentor Name', type: 'testimonial' }),
      expect.objectContaining({ title: 'Systems design', type: 'learning', progress: 70 }),
    ]));
    expect(publicResponse.body.profile.items).not.toEqual(expect.arrayContaining([
      expect.objectContaining({ title: 'Private draft', type: 'blog' }),
    ]));
    expect(publicResponse.body.profile).not.toHaveProperty('phone');
    expect(publicResponse.body.profile).not.toHaveProperty('email');
    expect(publicResponse.body.profile.resume.originalName).toBe('student-resume-v2.pdf');
    const qrDirectory = await request(app)
      .get('/api/admin/users?limit=50')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    const publishedStudent = qrDirectory.body.users.find((student) => student.email === 'owner@example.com');
    const privateStudent = qrDirectory.body.users.find((student) => student.email === 'other@example.com');
    const permanentProfile = await StudentProfile.findOne({ userId: ownerId }).lean();
    expect(publishedStudent.publicPortfolioSlug).toBe(permanentProfile.publicId);
    expect(publishedStudent).not.toHaveProperty('profile');
    expect(privateStudent.publicPortfolioSlug).toBeNull();
    const translatedProfile = await request(app).get(`/api/public/${ownerProfile.slug}?lang=te`).expect(200);
    expect(translatedProfile.body.profile).toMatchObject({ language: 'te', headline: 'విద్యార్థి డెవలపర్', about: 'నేను ఉపయోగకరమైన సాఫ్ట్‌వేర్ నిర్మిస్తాను.', metaTitle: 'పోర్ట్‌ఫోలియో' });
    expect(translatedProfile.body.profile.items).toEqual(expect.arrayContaining([
      expect.objectContaining({ type: 'project', title: 'పబ్లిక్ యాప్', description: 'ఒక ప్రాజెక్ట్' }),
    ]));
    await request(app).get(`/api/public/${ownerProfile.slug}?lang=fr`).expect(400);
    await request(app).get(`/api/public/${ownerProfile.slug}/business-card.vcf`)
      .expect(200)
      .expect('Content-Type', /text\/(x-)?vcard/)
      .expect((response) => {
        expect(response.text).toContain('FN:Owner Student');
        expect(response.text).not.toContain('EMAIL:');
        expect(response.text).not.toContain('TEL:');
      });
    await request(app)
      .get(`/api/public/${ownerProfile.slug}/resume`)
      .expect(200)
      .expect((response) => expect(response.body.toString()).toContain('%PDF-1.7'));
    const dashboard = await request(app)
      .get('/api/dashboard/overview')
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);
    expect(dashboard.body.stats).toMatchObject({
      totalProjects: 2,
      totalSkills: 0,
      totalVisitors: 1,
      resumeDownloads: 2,
      publishedArticles: 1,
    });
    const config = await PlatformConfig.findOne({ key: 'platform' })
      || await PlatformConfig.create({ key: 'platform' });
    const originalSections = [...config.sections];
    try {
      config.sections = originalSections.filter((section) => !['projects', 'resume', 'blog', 'testimonials', 'learning-journey'].includes(section));
      await config.save();
      const hiddenProfile = await request(app).get(`/api/public/${ownerProfile.slug}`).expect(200);
      expect(hiddenProfile.body.profile.items).toHaveLength(0);
      expect(hiddenProfile.body.profile.resume).toBeNull();
      await request(app).get(`/api/public/${ownerProfile.slug}/resume`).expect(404);
    } finally {
      config.sections = originalSections;
      await config.save();
    }
  });

  test('QR URLs are student-specific, public-only, and protected during regeneration', async () => {
    const storedProfile = await StudentProfile.findOne({ userId: ownerId }).lean();
    expect(storedProfile.theme.qrVersion).toBe(1);
    const origin = (process.env.FRONTEND_BASE_URL || process.env.CLIENT_URL || 'http://127.0.0.1:5173').replace(/\/+$/, '');

    await request(app)
      .get('/api/intelligence/profile/qr')
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200)
      .expect((response) => {
        expect(response.body).toMatchObject({
          canonicalUrl: `${origin}/portfolio/${storedProfile.publicId}`,
          publicUrl: `${origin}/portfolio/${storedProfile.publicId}?qrVersion=1`,
          qrVersion: 1,
        });
      });

    const unauthenticated = await request(app).get(`/api/admin/users/${ownerId}/qr`).expect(401);
    expect(unauthenticated.body).toHaveProperty('message');
    await request(app)
      .get(`/api/admin/users/${ownerId}/qr`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(403);
    await request(app)
      .get(`/api/admin/users/${otherId}/qr`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(409);
    await request(app)
      .get('/api/admin/users/not-an-object-id/qr')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(400);

    const adminQr = await request(app)
      .get(`/api/admin/users/${ownerId}/qr`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    const scannedUrl = new URL(adminQr.body.publicUrl);
    expect(scannedUrl.pathname).toBe(`/portfolio/${storedProfile.publicId}`);
    const scannedPortfolio = await request(app)
      .get(`/api${scannedUrl.pathname}${scannedUrl.search}`)
      .expect(200);
    expect(scannedPortfolio.body.profile.name).toBe('Owner Student');

    await request(app)
      .post(`/api/admin/users/${ownerId}/qr/regenerate`)
      .set('Authorization', `Bearer ${scopedAdminToken}`)
      .expect(403);
    const regenerated = await request(app)
      .post(`/api/admin/users/${ownerId}/qr/regenerate`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(regenerated.body.qrVersion).toBe(2);
    expect(regenerated.body.publicUrl).toContain('?qrVersion=2');

    const studentQr = await request(app)
      .get('/api/intelligence/profile/qr')
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);
    expect(studentQr.body.qrVersion).toBe(2);
    const studentRegenerated = await request(app)
      .post('/api/intelligence/profile/qr/regenerate')
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);
    expect(studentRegenerated.body.qrVersion).toBe(3);
  });

  test('resume builder saves profile-backed snapshots and scopes version history to its owner', async () => {
    const initial = await request(app)
      .get('/api/resume/builder')
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);
    expect(initial.body.resume.profile).toMatchObject({
      name: 'Owner Student',
      headline: 'Student developer',
      college: '',
    });
    expect(initial.body.resume.sections.projects).toEqual(expect.arrayContaining([
      expect.objectContaining({ title: 'Public App' }),
    ]));
    expect(initial.body.resume.contact.email).toBe('owner@example.com');

    const settings = {
      ...initial.body.settings,
      template: 'compact',
      summary: 'Building reliable student portfolio software.',
      hiddenSections: ['contact'],
    };
    await request(app)
      .put('/api/resume/builder')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send(settings)
      .expect(200)
      .expect((response) => expect(response.body.settings).toMatchObject(settings));
    await request(app)
      .put('/api/resume/builder')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ ...settings, template: 'unknown' })
      .expect(400);

    const created = await request(app)
      .post('/api/resume/builder/versions')
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(201);
    expect(created.body.version).toMatchObject({
      versionNumber: 1,
      snapshot: {
        template: 'compact',
        summary: 'Building reliable student portfolio software.',
        hiddenSections: ['contact'],
        profile: { name: 'Owner Student' },
      },
    });
    const versionId = created.body.version.id;
    const history = await request(app)
      .get('/api/resume/builder/versions')
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);
    expect(history.body.versions).toHaveLength(1);
    expect(history.body.versions[0].versionNumber).toBe(1);

    const savedVersion = await request(app)
      .get(`/api/resume/builder/versions/${versionId}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);
    expect(savedVersion.body.version.snapshot.contact.email).toBe('owner@example.com');
    await request(app)
      .get(`/api/resume/builder/versions/${versionId}`)
      .set('Authorization', `Bearer ${otherToken}`)
      .expect(404);
    await request(app)
      .get('/api/resume/builder')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(403);
  });

  test('assessments keep correct answers private and score timed student attempts on the server', async () => {
    const assessmentInput = {
      title: 'React Fundamentals',
      description: 'A short skills check.',
      durationMinutes: 20,
      passingScore: 60,
      assignToAll: true,
      assignedStudentIds: [],
      isActive: true,
      questions: [{
        prompt: 'Which hook stores local component state?',
        options: ['useState', 'useMemo'],
        correctOption: 0,
        skill: 'React',
      }],
    };
    const created = await request(app)
      .post('/api/intelligence/admin/assessments')
      .set('Authorization', `Bearer ${adminToken}`)
      .send(assessmentInput)
      .expect(201);
    const assessmentId = created.body.assessment.id;

    await request(app)
      .post('/api/intelligence/admin/assessments')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send(assessmentInput)
      .expect(403);

    const available = await request(app)
      .get('/api/intelligence/assessments')
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);
    expect(available.body.items).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: assessmentId, title: 'React Fundamentals', questionCount: 1 }),
    ]));

    const started = await request(app)
      .post(`/api/intelligence/assessments/${assessmentId}/start`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(201);
    const attemptId = started.body.attempt.id;
    const question = started.body.attempt.questions[0];
    expect(question).not.toHaveProperty('correctOption');
    await request(app)
      .get(`/api/intelligence/assessments/attempts/${attemptId}`)
      .set('Authorization', `Bearer ${otherToken}`)
      .expect(404);
    await request(app)
      .patch(`/api/intelligence/assessments/attempts/${attemptId}/answer`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ questionId: question.id, selectedOption: 6 })
      .expect(400);

    const answered = await request(app)
      .patch(`/api/intelligence/assessments/attempts/${attemptId}/answer`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ questionId: question.id, selectedOption: 0 })
      .expect(200);
    expect(answered.body.attempt.questions[0]).not.toHaveProperty('correctOption');

    const submitted = await request(app)
      .post(`/api/intelligence/assessments/attempts/${attemptId}/submit`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);
    expect(submitted.body.attempt).toMatchObject({
      status: 'submitted',
      score: 100,
      passed: true,
      correctCount: 1,
      totalQuestions: 1,
      skillScores: [{ skill: 'React', correct: 1, total: 1, score: 100 }],
    });
    expect(submitted.body.attempt.questions[0].correctOption).toBe(0);
    await request(app)
      .patch(`/api/intelligence/assessments/attempts/${attemptId}/answer`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ questionId: question.id, selectedOption: 1 })
      .expect(409);

    const results = await request(app)
      .get(`/api/intelligence/admin/assessments/${assessmentId}/results`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(results.body.items).toEqual(expect.arrayContaining([
      expect.objectContaining({
        student: expect.objectContaining({ email: 'owner@example.com' }),
        score: 100,
        passed: true,
      }),
    ]));

    const expiredAssessment = await request(app)
      .post('/api/intelligence/admin/assessments')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ ...assessmentInput, title: 'Expired Assessment', durationMinutes: 1 })
      .expect(201);
    const expiredAttempt = await request(app)
      .post(`/api/intelligence/assessments/${expiredAssessment.body.assessment.id}/start`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(201);
    const expiredRecord = await AssessmentAttempt.findById(expiredAttempt.body.attempt.id);
    expiredRecord.deadlineAt = new Date(Date.now() - 1000);
    await expiredRecord.save();
    await request(app)
      .patch(`/api/intelligence/assessments/attempts/${expiredAttempt.body.attempt.id}/answer`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        questionId: expiredAttempt.body.attempt.questions[0].id,
        selectedOption: 0,
      })
      .expect(409);
    const autoSubmitted = await request(app)
      .get(`/api/intelligence/assessments/attempts/${expiredAttempt.body.attempt.id}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);
    expect(autoSubmitted.body.attempt).toMatchObject({ status: 'submitted', score: 0, passed: false });
  });

  test('portfolio studio records privacy-preserving journeys, health, and uptime', async () => {
    const preview = await request(app)
      .get('/api/portfolio-tools/preview?lang=en')
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);
    expect(preview.body.profile.preview).toBe(true);
    expect(preview.body.profile).not.toHaveProperty('email');
    expect(preview.body.profile.items).toEqual(expect.arrayContaining([
      expect.objectContaining({ title: 'Public App', type: 'project' }),
    ]));
    expect(preview.body.profile.items).not.toEqual(expect.arrayContaining([
      expect.objectContaining({ title: 'Private Draft' }),
    ]));
    await request(app).get('/api/portfolio-tools/preview').expect(401);

    const sessionId = '40123456-7890-4abc-8def-0123456789ab';
    await request(app)
      .post(`/api/portfolio-tools/public/${ownerProfile.slug}/journey`)
      .send({ eventType: 'page', sessionId, target: 'portfolio' })
      .expect(202);
    await request(app)
      .post(`/api/portfolio-tools/public/${ownerProfile.slug}/journey`)
      .send({ eventType: 'section', sessionId, target: 'projects' })
      .expect(202);
    await request(app)
      .post(`/api/portfolio-tools/public/${ownerProfile.slug}/journey`)
      .send({ eventType: 'section', sessionId, target: 'projects' })
      .expect(202);
    await request(app)
      .post(`/api/portfolio-tools/public/${ownerProfile.slug}/journey`)
      .send({ eventType: 'page', sessionId: 'bad-session', target: 'portfolio' })
      .expect(400);

    const storedEvent = await mongoose.model('PortfolioJourneyEvent').findOne({ ownerId }).lean();
    expect(storedEvent.sessionHash).not.toContain(sessionId);
    const journey = await request(app)
      .get('/api/portfolio-tools/journey')
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);
    expect(journey.body).toMatchObject({ totalEvents: 3, uniqueJourneys: 1 });
    expect(journey.body.popularSteps).toEqual(expect.arrayContaining([
      expect.objectContaining({ type: 'section', target: 'projects', count: 2 }),
    ]));
    const otherJourney = await request(app)
      .get('/api/portfolio-tools/journey')
      .set('Authorization', `Bearer ${otherToken}`)
      .expect(200);
    expect(otherJourney.body.totalEvents).toBe(0);

    const health = await request(app)
      .get('/api/portfolio-tools/health')
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);
    expect(health.body.score).toBeGreaterThanOrEqual(0);
    expect(health.body.score).toBeLessThanOrEqual(100);
    expect(health.body.note).toContain('not fetched');

    const uptime = await request(app)
      .post('/api/portfolio-tools/uptime/check')
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);
    expect(uptime.body.check).toMatchObject({ status: 'up', database: 'connected' });
    const history = await request(app)
      .get('/api/portfolio-tools/uptime/history')
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);
    expect(history.body.checks).toHaveLength(1);
    await request(app).get('/api/portfolio-tools/health').expect(401);
  });

  test('discovery returns matching profiles only after publication approval', async () => {
    const registration = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Prathyaksha', email: 'prathyaksha@example.com', password: 'prathyaksha-secure-password' })
      .expect(201);
    const token = registration.body.token;
    await request(app)
      .patch('/api/profile')
      .set('Authorization', `Bearer ${token}`)
      .send({
        headline: 'MERN stack developer',
        about: 'Building full-stack web applications.',
        college: 'Siddhadhri Engineering College',
        department: 'Siddhadhri Engineering College',
        graduationYear: 2026,
      })
      .expect(200);
    await request(app)
      .post('/api/items/skill')
      .set('Authorization', `Bearer ${token}`)
      .send({ payload: { name: 'MERN Stack', category: 'Full Stack', level: 80 }, isPublic: true })
      .expect(201);
    await request(app)
      .post('/api/items/project')
      .set('Authorization', `Bearer ${token}`)
      .send({ payload: { title: 'Public MERN Showcase', description: 'Public project summary', category: 'Web', technologies: ['React', 'Express', 'MongoDB'] }, isPublic: true })
      .expect(201);
    await request(app)
      .post('/api/items/project')
      .set('Authorization', `Bearer ${token}`)
      .send({ payload: { title: 'PRIVATE_DISCOVERY_PROJECT', description: 'Never return private project data', category: 'AI/ML', technologies: ['Secret Tool'] }, isPublic: false })
      .expect(201);
    await request(app)
      .post('/api/items/education')
      .set('Authorization', `Bearer ${token}`)
      .send({ payload: { institution: 'Public Engineering College', degree: 'B.Tech', department: 'Computer Science', startYear: 2022, endYear: 2026 }, isPublic: true })
      .expect(201);
    await request(app)
      .post('/api/items/certification')
      .set('Authorization', `Bearer ${token}`)
      .send({ payload: { name: 'Public Cloud Certificate', issuer: 'Example Institute' }, isPublic: true })
      .expect(201);
    await request(app)
      .post('/api/items/achievement')
      .set('Authorization', `Bearer ${token}`)
      .send({ payload: { title: 'Public Hackathon Finalist', organization: 'Campus Hackathon' }, isPublic: true })
      .expect(201);

    const filters = new URLSearchParams({
      q: 'Prathyaksha',
      college: 'Siddhadhri Engineering College',
      department: 'Siddhadhri Engineering College',
      graduationYear: '2026',
      skill: 'mern stack',
    });
    await request(app).get(`/api/discovery?${filters}`).expect(200).expect((response) => {
      expect(response.body.items).toHaveLength(0);
    });

    const submission = await request(app)
      .post('/api/profile/submit')
      .set('Authorization', `Bearer ${token}`)
      .expect(201);
    await request(app).get(`/api/discovery?${filters}`).expect(200).expect((response) => {
      expect(response.body.items).toHaveLength(0);
    });
    await request(app)
      .patch(`/api/admin/submissions/${submission.body.submission._id}/review`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ decision: 'approved' })
      .expect(200);
    const approvedResults = await request(app).get(`/api/discovery?${filters}`).expect(200);
    expect(approvedResults.body.items).toEqual([
      expect.objectContaining({
        name: 'Prathyaksha',
        college: 'Siddhadhri Engineering College',
        department: 'Siddhadhri Engineering College',
        graduationYear: 2026,
        skills: ['MERN Stack'],
        projects: [expect.objectContaining({ title: 'Public MERN Showcase', technologies: ['React', 'Express', 'MongoDB'] })],
        education: [expect.objectContaining({ institution: 'Public Engineering College', degree: 'B.Tech' })],
        certifications: [expect.objectContaining({ name: 'Public Cloud Certificate' })],
        achievements: [expect.objectContaining({ title: 'Public Hackathon Finalist' })],
      }),
    ]);
    expect(JSON.stringify(approvedResults.body)).not.toContain('PRIVATE_DISCOVERY_PROJECT');
    expect(approvedResults.body.items[0]).not.toHaveProperty('email');
    expect(approvedResults.body.items[0]).not.toHaveProperty('phone');
    expect(approvedResults.body.featured.map((profile) => profile.slug)).toContain('prathyaksha');
    expect(approvedResults.body.recent.map((profile) => profile.slug)).toContain('prathyaksha');
    expect(approvedResults.body.categories.map((category) => category.label)).toEqual(expect.arrayContaining(['Developers', 'Designers', 'AI / ML', 'Web']));
    const assignedAcademicRecord = await request(app)
      .put(`/api/admin/users/${registration.body.user.id}/academic-record`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ department: 'Computer Science', course: 'B.Tech', year: 'Third Year', batch: '2023-2027', semester: 'Semester 5' })
      .expect(200);
    expect(assignedAcademicRecord.body.record).toMatchObject({
      department: 'Computer Science',
      course: 'B.Tech',
      year: 'Third Year',
      batch: '2023-2027',
      semester: 'Semester 5',
    });
    const ownAcademicRecord = await request(app)
      .get('/api/profile/academic-record')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(ownAcademicRecord.body.record).toMatchObject({ course: 'B.Tech', semester: 'Semester 5' });
    const publicPortfolio = await request(app).get('/api/public/prathyaksha').expect(200);
    expect(publicPortfolio.body.profile).not.toHaveProperty('academicRecord');
    expect(publicPortfolio.body.profile).not.toHaveProperty('course');
    expect(publicPortfolio.body.profile).not.toHaveProperty('batch');
    await request(app)
      .put(`/api/admin/users/${registration.body.user.id}/academic-record`)
      .set('Authorization', `Bearer ${scopedAdminToken}`)
      .send({ course: 'Unauthorized update' })
      .expect(403);
    await request(app)
      .put(`/api/admin/users/${registration.body.user.id}/academic-record`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ department: 'x'.repeat(151) })
      .expect(400);
    const technologyResults = await request(app)
      .get('/api/discovery?college=Siddhadhri%20Engineering%20College&technology=MongoDB')
      .expect(200);
    expect(technologyResults.body.items.map((profile) => profile.name)).toContain('Prathyaksha');
    const categoryResults = await request(app)
      .get('/api/discovery?college=Siddhadhri%20Engineering%20College&category=project%3AWeb')
      .expect(200);
    expect(categoryResults.body.items.map((profile) => profile.name)).toContain('Prathyaksha');
    const privateCategoryResults = await request(app)
      .get('/api/discovery?college=Siddhadhri%20Engineering%20College&category=project%3AAI%2FML')
      .expect(200);
    expect(privateCategoryResults.body.total).toBe(0);
    await StudentProfile.updateOne(
      { userId: registration.body.user.id },
      { $set: { 'sectionVisibility.achievements': false } },
    );
    const hiddenAchievements = await request(app).get(`/api/discovery?${filters}`).expect(200);
    expect(hiddenAchievements.body.items[0].achievements).toEqual([]);
    await StudentProfile.updateOne(
      { userId: registration.body.user.id },
      { $set: { 'sectionVisibility.achievements': true, 'sectionVisibility.projects': false } },
    );
    const hiddenProjects = await request(app)
      .get('/api/discovery?college=Siddhadhri%20Engineering%20College&technology=MongoDB')
      .expect(200);
    expect(hiddenProjects.body.total).toBe(0);
    const hiddenProjectCategory = await request(app)
      .get('/api/discovery?college=Siddhadhri%20Engineering%20College&category=project%3AWeb')
      .expect(200);
    expect(hiddenProjectCategory.body.total).toBe(0);
    await StudentProfile.updateOne(
      { userId: registration.body.user.id },
      { $set: { 'sectionVisibility.projects': true } },
    );
    await request(app).get('/api/discovery?sort=unknown').expect(400);

    const recentRegistration = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Recent Candidate', email: 'recent-candidate@example.com', password: 'recent-candidate-secure-password' })
      .expect(201);
    const recentToken = recentRegistration.body.token;
    await request(app)
      .patch('/api/profile')
      .set('Authorization', `Bearer ${recentToken}`)
      .send({
        headline: 'Newly published designer',
        about: 'A new public designer portfolio.',
        college: 'Siddhadhri Engineering College',
        department: 'Siddhadhri Engineering College',
        graduationYear: 2027,
      })
      .expect(200);
    await request(app)
      .post('/api/items/skill')
      .set('Authorization', `Bearer ${recentToken}`)
      .send({ payload: { name: 'Visual Design', category: 'Design' }, isPublic: true })
      .expect(201);
    await request(app)
      .post('/api/items/skill')
      .set('Authorization', `Bearer ${recentToken}`)
      .send({ payload: { name: 'MERN Stack', category: 'Full Stack' }, isPublic: true })
      .expect(201);
    const recentSubmission = await request(app)
      .post('/api/profile/submit')
      .set('Authorization', `Bearer ${recentToken}`)
      .expect(201);
    await request(app)
      .patch(`/api/admin/submissions/${recentSubmission.body.submission._id}/review`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ decision: 'approved' })
      .expect(200);

    const firstPage = await request(app).get('/api/discovery?sort=recent&page=1&limit=1').expect(200);
    expect(firstPage.body).toMatchObject({ page: 1, limit: 1 });
    expect(firstPage.body.total).toBeGreaterThanOrEqual(2);
    expect(firstPage.body.pages).toBe(firstPage.body.total);
    expect(firstPage.body.items[0].name).toBe('Recent Candidate');
    const secondPage = await request(app).get('/api/discovery?sort=recent&page=2&limit=1').expect(200);
    expect(secondPage.body.items[0].name).toBe('Prathyaksha');
    expect(firstPage.body.recent[0].name).toBe('Recent Candidate');
    expect(firstPage.body.featured.map((profile) => profile.name)).toContain('Prathyaksha');
    const relevant = await request(app)
      .get('/api/discovery?college=Siddhadhri%20Engineering%20College&department=Siddhadhri%20Engineering%20College&skill=MERN%20Stack&sort=relevant')
      .expect(200);
    expect(relevant.body.items.map((profile) => profile.name)).toEqual(['Prathyaksha', 'Recent Candidate']);
    const designerResults = await request(app).get('/api/discovery?category=designers').expect(200);
    expect(designerResults.body.items.map((profile) => profile.name)).toContain('Recent Candidate');
    const configuredCategoryResults = await request(app).get('/api/discovery?category=skill%3ADesign').expect(200);
    expect(configuredCategoryResults.body.items.map((profile) => profile.name)).toContain('Recent Candidate');
  });

  test('profile image upload validates image content, persists its URL, and replaces old files', async () => {
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');
    await request(app)
      .post('/api/profile/image')
      .attach('image', png, { filename: 'avatar.png', contentType: 'image/png' })
      .expect(401);

    const firstUpload = await request(app)
      .post('/api/profile/image')
      .set('Authorization', `Bearer ${otherToken}`)
      .attach('image', png, { filename: 'avatar.png', contentType: 'image/png' })
      .expect(201);
    expect(firstUpload.body.imageUrl).toMatch(/^\/api\/media\/profile\/[a-f0-9-]{36}\.png$/i);
    const storedProfile = await request(app)
      .get('/api/profile')
      .set('Authorization', `Bearer ${otherToken}`)
      .expect(200);
    expect(storedProfile.body.profile.brandKit.profileImageUrl).toBe(firstUpload.body.imageUrl);
    expect(storedProfile.body.profile.approvalStatus).toBe('draft');

    const imagePath = firstUpload.body.imageUrl.replace(/^\/api/, '');
    await request(app)
      .get(`/api${imagePath}`)
      .expect(200)
      .expect('Content-Type', 'image/png');
    await expect(fs.readFile(path.join(testProfileImageDirectory, path.basename(firstUpload.body.imageUrl))))
      .resolves.toEqual(png);
    await request(app)
      .patch('/api/profile')
      .set('Authorization', `Bearer ${otherToken}`)
      .send({ brandKit: storedProfile.body.profile.brandKit })
      .expect(200);

    const replacement = await request(app)
      .post('/api/profile/image')
      .set('Authorization', `Bearer ${otherToken}`)
      .attach('image', png, { filename: 'replacement.png', contentType: 'image/png' })
      .expect(201);
    expect(replacement.body.imageUrl).not.toBe(firstUpload.body.imageUrl);
    await request(app).get(`/api${imagePath}`).expect(404);
    await request(app)
      .post('/api/profile/image')
      .set('Authorization', `Bearer ${otherToken}`)
      .attach('image', Buffer.from('not an image'), { filename: 'fake.png', contentType: 'image/png' })
      .expect(400);
  });

  test('skill evidence is owner-scoped, admin-reviewed, and public only after portfolio approval', async () => {
    const skill = await request(app)
      .post('/api/items/skill')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ payload: { name: 'React', category: 'Frontend', level: 85 }, isPublic: true })
      .expect(201);
    const evidence = await request(app)
      .post('/api/items/skill-verification')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ payload: { skill: 'React', evidenceType: 'repository', evidenceUrl: 'https://github.com/example/react-project', projectTitle: 'Portfolio UI', notes: 'Reusable accessible components' } })
      .expect(201);
    expect(evidence.body.item).toMatchObject({ status: 'pending', isPublic: false });

    await request(app)
      .get('/api/admin/skill-verifications')
      .set('Authorization', `Bearer ${scopedAdminToken}`)
      .expect(403);
    const queue = await request(app)
      .get('/api/admin/skill-verifications')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(queue.body.items).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: evidence.body.item.id, skill: 'React', owner: expect.objectContaining({ email: 'owner@example.com' }) }),
    ]));
    await request(app)
      .patch(`/api/admin/skill-verifications/${evidence.body.item.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ decision: 'rejected', note: 'x' })
      .expect(400);
    const reviewed = await request(app)
      .patch(`/api/admin/skill-verifications/${evidence.body.item.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ decision: 'verified' })
      .expect(200);
    expect(reviewed.body.item).toMatchObject({ status: 'verified', isPublic: false });
    await request(app)
      .patch(`/api/admin/skill-verifications/${evidence.body.item.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ decision: 'verified' })
      .expect(404);

    const privatePublicView = await request(app).get(`/api/public/${ownerProfile.slug}`).expect(404);
    expect(privatePublicView.body.message).toMatch(/Published portfolio/);
    const publishedEvidence = await request(app)
      .patch(`/api/items/skill-verification/${evidence.body.item.id}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        payload: { skill: 'React', evidenceType: 'repository', evidenceUrl: 'https://github.com/example/react-project', projectTitle: 'Portfolio UI', notes: 'Reusable accessible components' },
        isPublic: true,
      })
      .expect(200);
    expect(publishedEvidence.body.item.isPublic).toBe(true);

    const submitted = await request(app)
      .post('/api/profile/submit')
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(201);
    await request(app)
      .patch(`/api/admin/submissions/${submitted.body.submission._id}/review`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ decision: 'approved' })
      .expect(200);
    await PortfolioSubmission.deleteOne({ _id: submitted.body.submission._id });
    await Notification.deleteMany({ relatedId: submitted.body.submission._id });
    const publicProfile = await request(app).get(`/api/public/${ownerProfile.slug}`).expect(200);
    expect(publicProfile.body.profile.items).toEqual(expect.arrayContaining([
      expect.objectContaining({
        id: skill.body.item.id,
        verificationStatus: 'verified',
        verificationEvidence: [expect.objectContaining({ evidenceType: 'repository', evidenceUrl: 'https://github.com/example/react-project' })],
      }),
    ]));
    expect(publicProfile.body.profile.items).not.toEqual(expect.arrayContaining([
      expect.objectContaining({ reviewerNote: expect.anything() }),
    ]));
  });

  test('code examples and interview practice stay private and save progress to MongoDB', async () => {
    const example = await request(app)
      .post('/api/items/code-example')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ payload: { title: 'Safe array map', language: 'javascript', code: 'const doubled = values.map(value => value * 2);', description: 'Transform an array without mutation.' }, isPublic: true })
      .expect(201);
    expect(example.body.item.isPublic).toBe(false);
    await request(app)
      .post('/api/items/interview-question')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ payload: { question: 'How does React reconcile updates?', answer: 'React compares the rendered element trees.', explanation: 'Reconciliation determines the minimal updates.', category: 'React', difficulty: 'intermediate', challenge: 'Explain keyed lists.' } })
      .expect(201);
    const ownerQuestions = await request(app)
      .get('/api/items/interview-question')
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);
    expect(ownerQuestions.body.items).toHaveLength(1);
    const question = ownerQuestions.body.items[0];
    expect(question).toMatchObject({ attempts: 0, mastered: false, isPublic: false });

    await request(app)
      .get('/api/items/interview-question')
      .set('Authorization', `Bearer ${otherToken}`)
      .expect(200)
      .expect((response) => expect(response.body.items).toHaveLength(0));
    const publicProfile = await request(app).get(`/api/public/${ownerProfile.slug}`).expect(200);
    expect(publicProfile.body.profile.items).not.toEqual(expect.arrayContaining([
      expect.objectContaining({ type: 'code-example' }),
      expect.objectContaining({ type: 'interview-question' }),
    ]));

    await request(app)
      .patch(`/api/items/interview-question/${question.id}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        payload: {
          question: question.question,
          answer: question.answer,
          explanation: question.explanation,
          category: question.category,
          difficulty: question.difficulty,
          challenge: question.challenge,
          attempts: 1,
          mastered: true,
          lastPracticedAt: new Date().toISOString(),
        },
      })
      .expect(200)
      .expect((response) => expect(response.body.item).toMatchObject({ attempts: 1, mastered: true, isPublic: false }));
  });

  test('contact CRM submissions and records stay owner-scoped with private workflow history', async () => {
    await request(app)
      .post(`/api/crm/contact/${ownerProfile.slug}`)
      .send({
        name: 'Recruiter Example',
        email: 'recruiter@example.com',
        message: 'I would like to discuss your recent project.',
        ownerId: otherToken,
      })
      .expect(201);
    const ownerList = await request(app)
      .get('/api/crm/messages?status=new')
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);
    expect(ownerList.body.messages).toHaveLength(1);
    expect(ownerList.body.messages[0]).toMatchObject({
      senderEmail: 'recruiter@example.com',
      status: 'new',
      priority: 'normal',
    });
    const messageId = ownerList.body.messages[0]._id;
    expect((await request(app).get('/api/crm/messages').set('Authorization', `Bearer ${otherToken}`).expect(200)).body.messages).toHaveLength(0);

    const followUpAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
    const updated = await request(app)
      .patch(`/api/crm/messages/${messageId}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ status: 'interview', priority: 'high', privateNotes: 'Schedule a first-round call.', followUpAt })
      .expect(200);
    expect(updated.body.message).toMatchObject({ status: 'interview', priority: 'high', privateNotes: 'Schedule a first-round call.' });
    expect(updated.body.message.statusHistory.map((entry) => entry.status)).toEqual(['new', 'interview']);
    await request(app)
      .patch(`/api/crm/messages/${messageId}`)
      .set('Authorization', `Bearer ${otherToken}`)
      .send({ status: 'archived' })
      .expect(404);
    await request(app)
      .get('/api/crm/messages')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(403);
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
    await request(app).get('/api/admin/activity')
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

  test('admin activity feed returns limited audit data only to administrators', async () => {
    const response = await request(app)
      .get('/api/admin/activity')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(response.body.activities.length).toBeLessThanOrEqual(12);
    expect(response.body.activities).toEqual(expect.arrayContaining([
      expect.objectContaining({ actor: 'Platform Admin', action: 'portfolio_rejected' }),
    ]));
    expect(response.body.activities[0]).not.toHaveProperty('ip');
    expect(response.body.activities[0]).not.toHaveProperty('details');
  });

  test('admin student directory supports validated filters, sorting, and pagination', async () => {
    const response = await request(app)
      .get('/api/admin/users?page=1&limit=1&status=active&sortBy=name&sortOrder=asc')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(response.body).toMatchObject({ page: 1, limit: 1, sortBy: 'name', sortOrder: 'asc', status: 'active' });
    expect(response.body.users).toHaveLength(1);
    expect(response.body.total).toBeGreaterThanOrEqual(2);
    await request(app)
      .get('/api/admin/users?status=unknown')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(400);
  });

  test('owner access and assigned admin permissions are enforced on the server', async () => {
    await request(app)
      .get('/api/admin/overview')
      .set('Authorization', `Bearer ${scopedAdminToken}`)
      .expect(403);
    await request(app)
      .get('/api/admin/activity')
      .set('Authorization', `Bearer ${scopedAdminToken}`)
      .expect(200);
    const overviewResponse = await request(app)
      .get('/api/admin/overview')
      .set('Authorization', `Bearer ${platformOwnerToken}`)
      .expect(200);
    expect(overviewResponse.body.analytics.registrationTrend).toHaveLength(6);
    expect(overviewResponse.body.analytics.registrationTrend
      .reduce((total, month) => total + month.registrations, 0)).toBeGreaterThan(0);
    expect(overviewResponse.body.analytics.topSkills).toEqual(expect.any(Array));
    expect(overviewResponse.body.analytics.assessments).toEqual({
      attempts: expect.any(Number),
      averageScore: expect.any(Number),
      passRate: expect.any(Number),
    });
    expect(overviewResponse.body.analytics.placements).toEqual({
      internshipListings: expect.any(Number),
      applications: expect.any(Number),
      interviews: expect.any(Number),
      selected: expect.any(Number),
    });
    await request(app)
      .get('/api/admin/users')
      .set('Authorization', `Bearer ${scopedAdminToken}`)
      .expect(403);
    await request(app)
      .patch(`/api/admin/admins/${scopedAdminId}/permissions`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ permissions: ['users:read'] })
      .expect(403);
    await request(app)
      .patch(`/api/admin/admins/${scopedAdminId}/permissions`)
      .set('Authorization', `Bearer ${platformOwnerToken}`)
      .send({ permissions: ['users:read'] })
      .expect(200)
      .expect((response) => expect(response.body.admin.permissions).toEqual(['users:read']));
    await request(app)
      .get('/api/admin/users')
      .set('Authorization', `Bearer ${scopedAdminToken}`)
      .expect(200);
  });

  test('only an owner can provision a scoped admin account', async () => {
    await request(app)
      .post('/api/admin/admins')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Blocked Admin',
        email: 'blocked-admin@example.com',
        password: 'a-strong-admin-password',
        permissions: ['audit:read'],
      })
      .expect(403);

    const response = await request(app)
      .post('/api/admin/admins')
      .set('Authorization', `Bearer ${platformOwnerToken}`)
      .send({
        name: 'Content Admin',
        email: 'content-admin@example.com',
        password: 'a-strong-admin-password',
        permissions: ['content:manage', 'audit:read'],
      })
      .expect(201);
    expect(response.body.admin).toMatchObject({
      name: 'Content Admin',
      role: 'admin',
      permissions: ['content:manage', 'audit:read'],
    });
    expect(response.body.admin).not.toHaveProperty('password');
    const provisioned = await User.findOne({ email: 'content-admin@example.com' }).select('+password +permissions');
    expect(await provisioned.comparePassword('a-strong-admin-password')).toBe(true);

    await request(app)
      .post('/api/admin/admins')
      .set('Authorization', `Bearer ${platformOwnerToken}`)
      .send({
        name: 'Invalid Admin',
        email: 'invalid-admin@example.com',
        password: 'a-strong-admin-password',
        permissions: ['database:delete'],
      })
      .expect(400);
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

  test('admin control center returns real metrics and protects telemetry endpoints', async () => {
    await User.updateOne({ _id: scopedAdminId }, { $set: { permissions: ['audit:read'] } });
    await request(app)
      .get('/api/admin/control/overview?period=30d')
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(403);
    await request(app)
      .get('/api/admin/control/overview?period=custom&from=invalid&to=invalid')
      .set('Authorization', `Bearer ${platformOwnerToken}`)
      .expect(400);
    await request(app)
      .get('/api/admin/control/overview')
      .set('Authorization', `Bearer ${scopedAdminToken}`)
      .expect(403);
    await request(app)
      .get('/api/admin/control/users/not-a-user-id')
      .set('Authorization', `Bearer ${platformOwnerToken}`)
      .expect(400);
    await request(app)
      .get('/api/admin/control/audit-logs?period=30d')
      .set('Authorization', `Bearer ${scopedAdminToken}`)
      .expect(200);

    const overviewResponse = await request(app)
      .get('/api/admin/control/overview?period=30d')
      .set('Authorization', `Bearer ${platformOwnerToken}`)
      .expect(200);
    expect(overviewResponse.body.stats).toEqual(expect.objectContaining({
      totalRegisteredUsers: expect.any(Number),
      currentlyActiveUsers: expect.any(Number),
      successfulLoginEvents: expect.any(Number),
      newRegistrations: expect.any(Number),
      failedLoginAttempts: expect.any(Number),
      pendingPortfolioApprovals: expect.any(Number),
      suspendedAccounts: expect.any(Number),
    }));

    const users = await request(app)
      .get('/api/admin/control/users?q=owner%40example.com&role=student')
      .set('Authorization', `Bearer ${platformOwnerToken}`)
      .expect(200);
    expect(users.body.users).toEqual(expect.arrayContaining([
      expect.objectContaining({ email: 'owner@example.com', totalLogins: expect.any(Number), lastLogin: expect.anything() }),
    ]));
    expect(users.body.users[0]).not.toHaveProperty('password');

    const detail = await request(app)
      .get(`/api/admin/control/users/${ownerId}`)
      .set('Authorization', `Bearer ${platformOwnerToken}`)
      .expect(200);
    expect(detail.body).toMatchObject({
      user: { email: 'owner@example.com', role: 'student' },
      totalLogins: expect.any(Number),
      activeSessions: expect.any(Number),
    });
    expect(detail.body.user).not.toHaveProperty('password');
    expect(detail.body.recentEvents[0]).not.toHaveProperty('sessionHash');
    expect(detail.body.recentEvents[0]).not.toHaveProperty('ipHash');
  });

  test('auth activity and analytics use real events without exposing secrets', async () => {
    await request(app)
      .post('/api/auth/login')
      .send({ email: 'unknown@example.com', password: 'not-a-real-password' })
      .expect(401);

    const activity = await request(app)
      .get('/api/admin/control/login-activity?period=30d&eventType=login_failure')
      .set('Authorization', `Bearer ${platformOwnerToken}`)
      .expect(200);
    const failedLogin = activity.body.events.find((event) => event.identifierLabel === 'u***@example.com');
    expect(failedLogin).toMatchObject({ eventType: 'login_failure', succeeded: false });
    expect(failedLogin.identifierLabel).not.toContain('unknown@example.com');
    expect(failedLogin).not.toHaveProperty('identifierHash');
    expect(failedLogin).not.toHaveProperty('ipHash');
    expect(failedLogin).not.toHaveProperty('sessionHash');

    const security = await request(app)
      .get('/api/admin/control/security?period=30d')
      .set('Authorization', `Bearer ${platformOwnerToken}`)
      .expect(200);
    expect(security.body.failedAttempts).toBeGreaterThanOrEqual(1);
    expect(security.body.recentFailures[0]).not.toHaveProperty('ipHash');

    const analytics = await request(app)
      .get('/api/admin/control/analytics?period=30d&unit=weekly')
      .set('Authorization', `Bearer ${platformOwnerToken}`)
      .expect(200);
    expect(analytics.body).toMatchObject({
      unit: 'weekly',
      accountStatus: { active: expect.any(Number), inactive: expect.any(Number) },
    });
    expect(analytics.body.loginTrend).toEqual(expect.arrayContaining([
      expect.objectContaining({ successfulLogins: expect.any(Number), failedLogins: expect.any(Number) }),
    ]));

    const owner = await User.findById(ownerId).select('authVersion');
    const expiredToken = jwt.sign(
      { sub: ownerId, ver: owner.authVersion, sid: crypto.randomUUID() },
      process.env.JWT_SECRET,
      { expiresIn: '-1s' },
    );
    await request(app)
      .get('/api/profile')
      .set('Authorization', `Bearer ${expiredToken}`)
      .expect(401);
    const expirationEvent = await require('../src/models/AuthEvent').findOne({
      userId: ownerId,
      eventType: 'session_expired',
    }).sort({ createdAt: -1 }).lean();
    expect(expirationEvent).toBeDefined();
    expect(expirationEvent).not.toHaveProperty('sessionHash');
  });

  test('admin notifications, preferences, account suspension, and session revocation work', async () => {
    const savedPreferences = await request(app)
      .put('/api/admin/control/notification-preferences')
      .set('Authorization', `Bearer ${platformOwnerToken}`)
      .send({ loginFrequency: 'all', emailEnabled: false })
      .expect(200);
    expect(savedPreferences.body.preferences).toMatchObject({ loginFrequency: 'all', emailEnabled: false });

    const ownerRecord = await User.findById(ownerId).select('workspaceId');
    const createdStudent = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Control Center Test',
        email: 'control-center-test@example.com',
        password: 'control-center-secure-password',
        workspaceId: String(ownerRecord.workspaceId),
      })
      .expect(201);
    const provisionedStudent = await User.findById(createdStudent.body.user.id).select('workspaceId');
    const provisionedProfile = await StudentProfile.findOne({ userId: provisionedStudent.id }).select('workspaceId');
    expect(provisionedStudent.workspaceId.toString()).not.toBe(ownerRecord.workspaceId.toString());
    expect(provisionedProfile.workspaceId.toString()).toBe(provisionedStudent.workspaceId.toString());
    const adminNotifications = await request(app)
      .get('/api/admin/control/notifications?limit=20')
      .set('Authorization', `Bearer ${platformOwnerToken}`)
      .expect(200);
    const accountNotification = adminNotifications.body.notifications.find((item) => item.type === 'new_account');
    expect(accountNotification).toBeDefined();
    expect(accountNotification.severity).toBe('info');
    await request(app)
      .patch(`/api/notifications/${accountNotification._id}/read`)
      .set('Authorization', `Bearer ${platformOwnerToken}`)
      .expect(200);
    await request(app)
      .get('/api/admin/control/notifications/stream')
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(403);

    const streamServer = await new Promise((resolve) => {
      const server = app.listen(0, () => resolve(server));
    });
    try {
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          liveRequest.destroy();
          reject(new Error('Admin notification stream did not send an event.'));
        }, 3000);
        const liveRequest = http.get({
          hostname: '127.0.0.1',
          port: streamServer.address().port,
          path: '/api/admin/control/notifications/stream',
          headers: { Authorization: `Bearer ${platformOwnerToken}` },
        }, (response) => {
          expect(response.statusCode).toBe(200);
          expect(response.headers['content-type']).toContain('text/event-stream');
          let streamText = '';
          response.on('data', (chunk) => {
            streamText += chunk.toString();
            if (streamText.includes('data: ')) {
              expect(streamText).toContain('event: notification');
              clearTimeout(timer);
              response.destroy();
              resolve();
            }
          });
        });
        liveRequest.on('error', (error) => {
          if (error.code !== 'ECONNRESET') {
            clearTimeout(timer);
            reject(error);
          }
        });
      });
    } finally {
      await new Promise((resolve) => streamServer.close(resolve));
    }

    await request(app)
      .patch(`/api/admin/control/users/${otherId}/status`)
      .set('Authorization', `Bearer ${platformOwnerToken}`)
      .send({ status: 'suspended' })
      .expect(200)
      .expect((response) => expect(response.body.user).toMatchObject({ accountStatus: 'suspended', isActive: false }));
    await request(app)
      .get('/api/profile')
      .set('Authorization', `Bearer ${otherToken}`)
      .expect(401);
    expect(await AuthEvent.countDocuments({ userId: otherId, eventType: 'session_revoked' })).toBeGreaterThan(0);

    await request(app)
      .patch(`/api/admin/control/users/${otherId}/status`)
      .set('Authorization', `Bearer ${platformOwnerToken}`)
      .send({ status: 'active' })
      .expect(200);
    const restoredLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: 'other@example.com', password: 'other-secure-password' })
      .expect(200);
    otherToken = restoredLogin.body.token;
    const sessions = await request(app)
      .get('/api/admin/control/sessions?q=other%40example.com')
      .set('Authorization', `Bearer ${platformOwnerToken}`)
      .expect(200);
    expect(sessions.body.sessions).toEqual(expect.arrayContaining([
      expect.objectContaining({ user: expect.objectContaining({ email: 'other@example.com' }) }),
    ]));
    const sessionId = sessions.body.sessions[0].id;
    expect(sessions.body.sessions[0]).not.toHaveProperty('sessionHash');
    await request(app)
      .delete(`/api/admin/control/sessions/${sessionId}`)
      .set('Authorization', `Bearer ${platformOwnerToken}`)
      .expect(200);
    await request(app)
      .get('/api/profile')
      .set('Authorization', `Bearer ${otherToken}`)
      .expect(401);

    await request(app)
      .get('/api/admin/control/audit-logs?period=30d')
      .set('Authorization', `Bearer ${platformOwnerToken}`)
      .expect(200)
      .expect((response) => {
        expect(response.body.logs).toEqual(expect.arrayContaining([
          expect.objectContaining({ action: 'user_account_suspended' }),
          expect.objectContaining({ action: 'user_session_revoked' }),
        ]));
        expect(response.body.logs[0]).not.toHaveProperty('ip');
      });
    expect(createdStudent.body.user).not.toHaveProperty('workspaceId');
  });
});
