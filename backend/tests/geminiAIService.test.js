const {
  classifyProviderError,
  generateText,
  isProviderConfigured,
  retryDelay,
} = require('../src/services/geminiAIService');

describe('Gemini writing service', () => {
  const originalApiKey = process.env.GEMINI_API_KEY;
  const originalModel = process.env.GEMINI_MODEL;

  beforeEach(() => {
    process.env.GEMINI_API_KEY = 'test-key-not-a-real-secret';
    process.env.GEMINI_MODEL = 'gemini-test-model';
  });

  afterEach(() => {
    if (originalApiKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = originalApiKey;
    if (originalModel === undefined) delete process.env.GEMINI_MODEL;
    else process.env.GEMINI_MODEL = originalModel;
    jest.restoreAllMocks();
  });

  test('sends a writing prompt to Gemini and returns user-facing text only', async () => {
    const fetchMock = jest.spyOn(global, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({
        candidates: [{
          content: {
            parts: [
              { text: 'Internal reasoning that is not for the user.', thought: true },
              { text: 'A practical resume suggestion.' },
            ],
          },
        }],
      }),
    });

    await expect(generateText('Write a factual resume summary.'))
      .resolves.toBe('A practical resume suggestion.');

    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe('https://generativelanguage.googleapis.com/v1beta/models/gemini-test-model:generateContent');
    expect(options.headers).toEqual({
      'x-goog-api-key': 'test-key-not-a-real-secret',
      'Content-Type': 'application/json',
    });
    expect(JSON.parse(options.body)).toMatchObject({
      contents: [{ role: 'user', parts: [{ text: 'Write a factual resume summary.' }] }],
      generationConfig: { maxOutputTokens: 1200 },
    });
    expect(JSON.parse(options.body).systemInstruction.parts[0].text).toMatch(/user-reviewed/i);
  });

  test('fails explicitly without an API key', async () => {
    const fetchMock = jest.spyOn(global, 'fetch');
    delete process.env.GEMINI_API_KEY;

    expect(isProviderConfigured()).toBe(false);
    await expect(generateText('Write a summary.')).rejects.toMatchObject({ statusCode: 503 });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  test('maps provider configuration errors without exposing provider response details', () => {
    const invalidKey = classifyProviderError(400, {
      error: { status: 'INVALID_ARGUMENT', message: 'API key not valid. private details' },
    });
    const forbidden = classifyProviderError(403, {
      error: { message: 'private project permission details' },
    });
    const invalidRequest = classifyProviderError(400, {
      error: { message: 'private invalid request details' },
    });
    const tooLong = classifyProviderError(400, {
      error: { message: 'Input token count exceeds context length' },
    });
    const unavailableModel = classifyProviderError(404, {
      error: { status: 'NOT_FOUND', message: 'private model details' },
    });

    expect(invalidKey.statusCode).toBe(503);
    expect(invalidKey.message).toMatch(/GEMINI_API_KEY/);
    expect(invalidKey.message).not.toContain('private details');
    expect(forbidden.statusCode).toBe(503);
    expect(forbidden.message).toMatch(/permissions/i);
    expect(forbidden.message).not.toContain('private project permission details');
    expect(invalidRequest.statusCode).toBe(400);
    expect(invalidRequest.message).not.toContain('private invalid request details');
    expect(tooLong.message).toMatch(/writing request/i);
    expect(unavailableModel.statusCode).toBe(503);
    expect(unavailableModel.message).toMatch(/GEMINI_MODEL/);
    expect(unavailableModel.message).not.toContain('private model details');
  });

  test('distinguishes quota exhaustion from temporary rate limits', () => {
    const quota = classifyProviderError(429, {
      error: { status: 'RESOURCE_EXHAUSTED', message: 'Project quota exceeded' },
    });
    const rateLimit = classifyProviderError(429, {
      error: { status: 'RESOURCE_EXHAUSTED', message: 'Too many requests' },
    }, '2');
    const longWait = classifyProviderError(429, {
      error: { status: 'RESOURCE_EXHAUSTED', message: 'Too many requests' },
    }, '60');

    expect(quota.statusCode).toBe(503);
    expect(quota.message).toMatch(/quota/i);
    expect(rateLimit.statusCode).toBe(429);
    expect(rateLimit.retryAfter).toBe(2);
    expect(longWait.retryAfter).toBe(60);
    expect(retryDelay(10)).toBeLessThanOrEqual(3000);
    expect(retryDelay(0, '60')).toBeNull();
  });

  test('retries transient errors and reports safe network failures', async () => {
    const fetchMock = jest.spyOn(global, 'fetch')
      .mockResolvedValueOnce({
        ok: false,
        status: 500,
        headers: { get: () => null },
        json: async () => ({ error: { message: 'private server response body' } }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ candidates: [{ content: { parts: [{ text: 'Recovered draft.' }] } }] }),
      });

    await expect(generateText('Write a summary.')).resolves.toBe('Recovered draft.');
    expect(fetchMock).toHaveBeenCalledTimes(2);

    fetchMock.mockRejectedValueOnce(new Error('private network diagnostic'));
    await expect(generateText('Write a summary.')).rejects.toMatchObject({
      statusCode: 502,
      message: 'The AI provider could not be reached. Please try again.',
    });

    const timeout = new Error('private timeout diagnostic');
    timeout.name = 'TimeoutError';
    fetchMock.mockRejectedValueOnce(timeout);
    await expect(generateText('Write a summary.')).rejects.toMatchObject({ statusCode: 504 });
  });

  test('does not retry quota exhaustion and rejects unusable provider responses', async () => {
    const fetchMock = jest.spyOn(global, 'fetch').mockResolvedValueOnce({
      ok: false,
      status: 429,
      headers: { get: () => null },
      json: async () => ({ error: { status: 'RESOURCE_EXHAUSTED', message: 'Quota exceeded' } }),
    });
    await expect(generateText('Write a summary.')).rejects.toMatchObject({ statusCode: 503 });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    fetchMock.mockResolvedValueOnce({ ok: true, json: async () => ({ candidates: [] }) });
    await expect(generateText('Write a summary.')).rejects.toMatchObject({ statusCode: 502 });
  });
});
