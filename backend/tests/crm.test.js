const express = require('express');
const request = require('supertest');
const ContactMessage = require('../src/models/ContactMessage');
const crmRouter = require('../src/routes/crm');
const { validate } = require('../src/validators/schemas');
const { contactSubmission } = require('../src/validators/crmSchemas');

describe('CRM contact backend slice', () => {
  test('contact submissions validate sender fields and discard client-supplied ownership', () => {
    const req = {
      body: {
        name: 'Taylor Student',
        email: 'taylor@example.com',
        message: 'Please contact me about your work.',
        ownerId: 'client-controlled-id',
      },
    };
    const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };
    const next = jest.fn();

    validate(contactSubmission)(req, res, next);

    expect(next).toHaveBeenCalledTimes(1);
    expect(req.body).toEqual({
      name: 'Taylor Student',
      email: 'taylor@example.com',
      message: 'Please contact me about your work.',
    });
  });

  test('rejects invalid public contact payloads without reaching persistence', async () => {
    const app = express();
    app.use(express.json());
    app.use('/api/crm', crmRouter);

    const response = await request(app)
      .post('/api/crm/contact/some-profile')
      .send({ name: 'T', email: 'not-an-email', message: 'short' });

    expect(response.status).toBe(400);
  });

  test('contact messages retain private fields and initialize safe CRM defaults', () => {
    const message = new ContactMessage({
      ownerId: '507f1f77bcf86cd799439011',
      profileId: '507f1f77bcf86cd799439012',
      profileSlug: 'sample-student',
      senderName: 'Taylor Student',
      senderEmail: 'taylor@example.com',
      message: 'Please contact me about your work.',
    });

    expect(message.status).toBe('new');
    expect(message.priority).toBe('normal');
    expect(message.privateNotes).toBe('');
    expect(message.followUpAt).toBeNull();
    expect(message.statusHistory).toHaveLength(0);
    expect(message.activityHistory).toHaveLength(0);
    expect(message.validateSync()).toBeUndefined();
  });
});
