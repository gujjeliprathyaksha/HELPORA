const request = require('supertest');
const mongoose = require('mongoose');
const app = require('../src/app');

describe('Helpora API foundation', () => {
  test('provides a health endpoint without exposing environment details', async () => {
    const response = await request(app).get('/api/health');
    expect(response.status).toBe(200);
    expect(response.body.status).toBe('ok');
    expect(response.body).not.toHaveProperty('env');
  });

  test('rejects profile access without a token', async () => {
    const response = await request(app).get('/api/profile');
    expect(response.status).toBe(401);
  });

  test('keeps portfolio dashboard statistics private', async () => {
    const response = await request(app).get('/api/dashboard/overview');
    expect(response.status).toBe(401);
  });

  afterAll(async () => {
    await mongoose.disconnect();
  });
});
