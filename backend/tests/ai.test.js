const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');

const originalJwtSecret = process.env.JWT_SECRET;
const originalGeminiKey = process.env.GEMINI_API_KEY;
const originalDailyLimit = process.env.AI_DAILY_REQUEST_LIMIT;
const originalRateLimit = process.env.AI_WRITING_RATE_LIMIT_PER_MINUTE;
process.env.JWT_SECRET = 'helpora-ai-test-secret-that-is-long-enough';
process.env.AI_DAILY_REQUEST_LIMIT = '2';
process.env.AI_WRITING_RATE_LIMIT_PER_MINUTE = '10';
delete process.env.GEMINI_API_KEY;

const app = require('../src/app');
const AIUsage = require('../src/models/AIUsage');
const { aiWriter } = require('../src/validators/schemas').schemas;

jest.setTimeout(30000);

describe('AI Portfolio Studio API', () => {
  let database;
  let studentToken;
  let studentId;

  beforeAll(async () => {
    database = await MongoMemoryServer.create({ binary: { version: '7.0.24' } });
    await mongoose.connect(database.getUri());
    const response = await request(app).post('/api/auth/register').send({
      name: 'AI Studio Student',
      email: 'ai-studio-student@example.com',
      password: 'student-secure-password',
    });
    expect(response.status).toBe(201);
    studentToken = response.body.token;
    studentId = response.body.user.id;
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  afterAll(async () => {
    await mongoose.disconnect();
    if (database) await database.stop();
    if (originalJwtSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = originalJwtSecret;
    if (originalGeminiKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = originalGeminiKey;
    if (originalDailyLimit === undefined) delete process.env.AI_DAILY_REQUEST_LIMIT;
    else process.env.AI_DAILY_REQUEST_LIMIT = originalDailyLimit;
    if (originalRateLimit === undefined) delete process.env.AI_WRITING_RATE_LIMIT_PER_MINUTE;
    else process.env.AI_WRITING_RATE_LIMIT_PER_MINUTE = originalRateLimit;
  });

  test('requires authentication, reports provider availability, and no longer exposes chat routes', async () => {
    await request(app).get('/api/ai/status').expect(401);
    await request(app)
      .get('/api/ai/status')
      .set('Authorization', `Bearer ${studentToken}`)
      .expect(200)
      .expect(({ body }) => {
        expect(body.configured).toBe(false);
        expect(body.usage).toMatchObject({ limit: 2, used: 0, remaining: 2 });
      });
    await request(app)
      .get('/api/ai/conversations')
      .set('Authorization', `Bearer ${studentToken}`)
      .expect(404);
  });

  test('accepts only the six requested writing tasks', () => {
    const tasks = [
      'about',
      'professional-headline',
      'project-description',
      'resume-summary',
      'skills-summary',
      'career-description',
    ];
    for (const task of tasks) {
      expect(aiWriter.validate({ task, context: { detail: 'Relevant user-provided detail' } }).error).toBeUndefined();
    }
    expect(aiWriter.validate({ task: 'resume-bullets', context: {} }).error).toBeDefined();
  });

  test('does not call Gemini or consume quota when the provider is unavailable', async () => {
    await AIUsage.deleteMany({ userId: studentId });
    const fetchMock = jest.spyOn(global, 'fetch');

    await request(app)
      .post('/api/ai/write')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ task: 'about', context: { background: 'Computer science student' } })
      .expect(503);

    expect(fetchMock).not.toHaveBeenCalled();
    const usage = await AIUsage.findOne({ userId: studentId }).select('messageCount').lean();
    expect(usage?.messageCount || 0).toBe(0);
  });

  test('returns an editable draft and enforces the daily per-user quota', async () => {
    await AIUsage.deleteMany({ userId: studentId });
    process.env.GEMINI_API_KEY = 'test-gemini-api-key';
    const fetchMock = jest.spyOn(global, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({
        candidates: [{ content: { parts: [{ text: 'Built a responsive portfolio dashboard.' }] } }],
      }),
    });

    const payload = {
      task: 'project-description',
      context: { title: 'Portfolio dashboard', technologies: ['React', 'Express'] },
    };
    const first = await request(app)
      .post('/api/ai/write')
      .set('Authorization', `Bearer ${studentToken}`)
      .send(payload)
      .expect(200);
    expect(first.body.draft).toBe('Built a responsive portfolio dashboard.');
    expect(first.body.usage).toMatchObject({ limit: 2, used: 1, remaining: 1 });
    expect(first.body).not.toHaveProperty('conversation');
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).contents[0].parts[0].text)
      .toContain('"technologies":["React","Express"]');

    await request(app)
      .post('/api/ai/write')
      .set('Authorization', `Bearer ${studentToken}`)
      .send(payload)
      .expect(200);
    await request(app)
      .post('/api/ai/write')
      .set('Authorization', `Bearer ${studentToken}`)
      .send(payload)
      .expect(429);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  test('reports invalid Gemini credentials without leaking provider details or consuming quota', async () => {
    await AIUsage.deleteMany({ userId: studentId });
    process.env.GEMINI_API_KEY = 'test-gemini-api-key';
    jest.spyOn(global, 'fetch').mockResolvedValue({
      ok: false,
      status: 400,
      headers: { get: () => null },
      json: async () => ({
        error: { status: 'INVALID_ARGUMENT', message: 'API key not valid. private provider details' },
      }),
    });

    const response = await request(app)
      .post('/api/ai/write')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ task: 'about', context: { background: 'Computer science student' } })
      .expect(503);

    expect(response.body.message).toMatch(/GEMINI_API_KEY/);
    expect(response.body.message).not.toContain('private provider details');
    const usage = await AIUsage.findOne({ userId: studentId }).select('messageCount').lean();
    expect(usage?.messageCount || 0).toBe(0);
  });
});
