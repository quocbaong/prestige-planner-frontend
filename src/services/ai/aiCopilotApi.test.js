import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import {
  createAiCopilotApi,
  COPILOT_GENERATION_TYPES,
  COPILOT_CONSTRAINT_ALLOWLIST,
  isValidIdempotencyKey,
  newIdempotencyKey,
} from './aiCopilotApi.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

function loadFixture(filename) {
  const filePath = join(__dirname, '__fixtures__', filename);
  const raw = readFileSync(filePath, 'utf-8');
  return JSON.parse(raw.replace(/^\uFEFF/, ''));
}

function createFakeHttpClient({ getHandler, postHandler } = {}) {
  const calls = [];
  return {
    calls,
    async get(url, config) {
      calls.push({ method: 'GET', url, config });
      if (typeof getHandler === 'function') {
        return getHandler(url, config);
      }
      return { status: 200, data: {} };
    },
    async post(url, data, config) {
      calls.push({ method: 'POST', url, data, config });
      if (typeof postHandler === 'function') {
        return postHandler(url, data, config);
      }
      return { status: 200, data: {} };
    },
  };
}

test('createAiCopilotApi requires httpClient with get and post methods', () => {
  assert.throws(() => createAiCopilotApi(null), /httpClient with get\(\) and post\(\) methods is required/);
  assert.throws(() => createAiCopilotApi({ get() {} }), /httpClient with get\(\) and post\(\) methods is required/);
  assert.throws(() => createAiCopilotApi({ post() {} }), /httpClient with get\(\) and post\(\) methods is required/);
});

test('createGeneration sends exact Contract §6 body and Idempotency-Key header', async () => {
  const queuedFixture = loadFixture('copilot-queued.example.json');
  const fakeClient = createFakeHttpClient({
    postHandler: async (url, data, config) => {
      assert.equal(url, '/ai/organizer/generations');
      assert.equal(config?.headers?.['Idempotency-Key'], 'copilot-submit-001');
      assert.deepEqual(data, {
        type: 'EVENT_DRAFT',
        brief: 'Soạn bản nháp buổi thực hành in thủ công.',
        locale: 'vi-VN',
        timezone: 'Asia/Ho_Chi_Minh',
        eventId: 'evt-123',
        constraints: {
          audience: 'Sinh viên thiết kế',
          maxAttendees: 30,
          tone: 'Ấm áp',
        },
        formRevision: 2,
      });
      return { status: 202, data: queuedFixture };
    },
  });

  const api = createAiCopilotApi(fakeClient);
  const result = await api.createGeneration(
    {
      type: 'EVENT_DRAFT',
      brief: 'Soạn bản nháp buổi thực hành in thủ công.',
      locale: 'vi-VN',
      timezone: 'Asia/Ho_Chi_Minh',
      eventId: 'evt-123',
      constraints: {
        audience: 'Sinh viên thiết kế',
        maxAttendees: 30,
        tone: 'Ấm áp',
      },
      formRevision: 2,
      // Extra fields that must never be forwarded
      requester: 'spoofed',
      role: 'ADMIN',
      model: 'deepseek-flash',
      promptVersion: 'v99',
      provider: 'google',
    },
    'copilot-submit-001'
  );

  assert.equal(result.id, queuedFixture.id);
  assert.equal(result.status, 'QUEUED');
  assert.equal(fakeClient.calls.length, 1);
});

test('createGeneration rejects brief of 8001 chars, empty brief, invalid type, and unknown constraints without HTTP call', async () => {
  const fakeClient = createFakeHttpClient();
  const api = createAiCopilotApi(fakeClient);

  await assert.rejects(
    () =>
      api.createGeneration(
        {
          type: 'EVENT_DRAFT',
          brief: 'a'.repeat(8001),
          locale: 'vi-VN',
          timezone: 'Asia/Ho_Chi_Minh',
        },
        'key-1'
      ),
    (err) => err.code === 'AI_INPUT_INVALID' && err.httpStatus === 422
  );

  await assert.rejects(
    () =>
      api.createGeneration(
        {
          type: 'EVENT_DRAFT',
          brief: '   ',
          locale: 'vi-VN',
          timezone: 'Asia/Ho_Chi_Minh',
        },
        'key-2'
      ),
    (err) => err.code === 'AI_INPUT_INVALID'
  );

  await assert.rejects(
    () =>
      api.createGeneration(
        {
          type: 'UNKNOWN_TYPE',
          brief: 'Hợp lệ',
          locale: 'vi-VN',
          timezone: 'Asia/Ho_Chi_Minh',
        },
        'key-3'
      ),
    (err) => err.code === 'AI_INPUT_INVALID'
  );

  // BANNER does not allow maxItems
  await assert.rejects(
    () =>
      api.createGeneration(
        {
          type: 'BANNER',
          brief: 'Tạo ảnh nền',
          locale: 'vi-VN',
          timezone: 'Asia/Ho_Chi_Minh',
          constraints: { maxItems: 4 },
        },
        'key-4'
      ),
    (err) => err.code === 'AI_INPUT_INVALID'
  );

  // SCHEDULE maxItems out of 1..30 range
  await assert.rejects(
    () =>
      api.createGeneration(
        {
          type: 'SCHEDULE',
          brief: 'Lịch trình',
          locale: 'vi-VN',
          timezone: 'Asia/Ho_Chi_Minh',
          constraints: { maxItems: 31 },
        },
        'key-5'
      ),
    (err) => err.code === 'AI_INPUT_INVALID'
  );

  assert.equal(fakeClient.calls.length, 0);
});

test('createGeneration accepts brief of exactly 8000 chars and reuses same Idempotency-Key on network retry', async () => {
  let attempt = 0;
  const queuedFixture = loadFixture('copilot-queued.example.json');
  const fakeClient = createFakeHttpClient({
    postHandler: async (_url, _data, config) => {
      attempt += 1;
      if (attempt === 1) {
        const netErr = new Error('Network timeout');
        netErr.code = 'ECONNABORTED';
        throw netErr;
      }
      assert.equal(config?.headers?.['Idempotency-Key'], 'stable-submit-key');
      return { status: 200, data: queuedFixture };
    },
  });

  const api = createAiCopilotApi(fakeClient);
  const payload = {
    type: 'DESCRIPTION',
    brief: 'a'.repeat(8000),
    locale: 'vi-VN',
    timezone: 'Asia/Ho_Chi_Minh',
  };

  await assert.rejects(() => api.createGeneration(payload, 'stable-submit-key'));
  const retried = await api.createGeneration(payload, 'stable-submit-key');

  assert.equal(retried.id, queuedFixture.id);
  assert.equal(fakeClient.calls.length, 2);
  assert.equal(fakeClient.calls[0].config.headers['Idempotency-Key'], 'stable-submit-key');
  assert.equal(fakeClient.calls[1].config.headers['Idempotency-Key'], 'stable-submit-key');
});

test('getGeneration calls GET /ai/organizer/generations/{id} and maps 410 AI_ARTIFACT_EXPIRED', async () => {
  const expiredFixture = loadFixture('copilot-artifact-expired.example.json');
  const fakeClient = createFakeHttpClient({
    getHandler: async (url) => {
      assert.equal(url, '/ai/organizer/generations/gen-expired');
      const err = new Error('Gone');
      err.response = { status: 410, data: expiredFixture };
      throw err;
    },
  });

  const api = createAiCopilotApi(fakeClient);
  await assert.rejects(
    () => api.getGeneration('gen-expired'),
    (err) => err.code === 'AI_ARTIFACT_EXPIRED' && err.httpStatus === 410
  );
});

test('cancelGeneration and retryGeneration send expectedVersion and Idempotency-Key', async () => {
  const cancelledFixture = loadFixture('copilot-cancelled.example.json');
  const retryFixture = loadFixture('copilot-retry-accepted.example.json');

  const fakeClient = createFakeHttpClient({
    postHandler: async (url, data, config) => {
      if (url.endsWith('/cancel')) {
        assert.equal(url, '/ai/organizer/generations/gen-1/cancel');
        assert.deepEqual(data, { expectedVersion: 2 });
        assert.equal(config?.headers?.['Idempotency-Key'], 'cancel-key-1');
        return { status: 200, data: cancelledFixture };
      }
      assert.equal(url, '/ai/organizer/generations/gen-2/retry');
      assert.deepEqual(data, { expectedVersion: 3 });
      assert.equal(config?.headers?.['Idempotency-Key'], 'retry-key-1');
      return { status: 202, data: retryFixture };
    },
  });

  const api = createAiCopilotApi(fakeClient);
  const cancelled = await api.cancelGeneration('gen-1', 2, 'cancel-key-1');
  assert.equal(cancelled.status, 'CANCELLED');

  const retried = await api.retryGeneration('gen-2', 3, 'retry-key-1');
  assert.equal(retried.id, retryFixture.id);
  assert.equal(retried.retryOf, retryFixture.retryOf);
});

test('fetchGenerationImage strips leading /api/v1 and requests blob responseType', async () => {
  const bannerFixture = loadFixture('copilot-banner.example.json');
  const imageUrl = bannerFixture.artifact.images[0].url;
  const fakeBlob = new Blob(['png-bytes'], { type: 'image/png' });

  const fakeClient = createFakeHttpClient({
    getHandler: async (url, config) => {
      assert.equal(
        url,
        '/ai/organizer/generations/00000000-0000-4000-8000-000000000006/images/00000000-0000-4000-8000-000000000101'
      );
      assert.equal(config?.responseType, 'blob');
      return { status: 200, data: fakeBlob };
    },
  });

  const api = createAiCopilotApi(fakeClient);
  const blob = await api.fetchGenerationImage(imageUrl);
  assert.equal(blob, fakeBlob);
});

test('when aiEnabled is false, mutation methods fail closed with AI_DISABLED without HTTP calls', async () => {
  const fakeClient = createFakeHttpClient();
  const api = createAiCopilotApi(fakeClient, { aiEnabled: false });

  await assert.rejects(
    () =>
      api.createGeneration(
        {
          type: 'EVENT_DRAFT',
          brief: 'Test',
          locale: 'vi-VN',
          timezone: 'Asia/Ho_Chi_Minh',
        },
        'k-1'
      ),
    (err) => err.code === 'AI_DISABLED' && err.httpStatus === 503
  );
  await assert.rejects(() => api.cancelGeneration('gen-1', 1, 'k-2'), (err) => err.code === 'AI_DISABLED');
  await assert.rejects(() => api.retryGeneration('gen-1', 1, 'k-3'), (err) => err.code === 'AI_DISABLED');
  assert.equal(fakeClient.calls.length, 0);
});

test('HTTP abort preserves AbortError so copilotState does not treat it as cancel', async () => {
  const fakeClient = createFakeHttpClient({
    getHandler: async () => {
      const err = new Error('canceled');
      err.name = 'CanceledError';
      err.code = 'ERR_CANCELED';
      throw err;
    },
  });

  const api = createAiCopilotApi(fakeClient);
  await assert.rejects(
    () => api.getGeneration('gen-1'),
    (err) => err.name === 'AbortError' && err.isAbort === true
  );
});

test('COPILOT_CONSTRAINT_ALLOWLIST covers all 9 generation types and idempotency keys match contract', () => {
  assert.equal(COPILOT_GENERATION_TYPES.length, 9);
  for (const type of COPILOT_GENERATION_TYPES) {
    assert.ok(Array.isArray(COPILOT_CONSTRAINT_ALLOWLIST[type]));
  }
  const key = newIdempotencyKey('copilot');
  assert.equal(isValidIdempotencyKey(key), true);
});

test('createGeneration, cancelGeneration, and retryGeneration require a valid Idempotency-Key with zero HTTP calls', async () => {
  const fakeClient = createFakeHttpClient();
  const api = createAiCopilotApi(fakeClient);
  const validPayload = {
    type: 'EVENT_DRAFT',
    brief: 'Soạn bản nháp sự kiện.',
    locale: 'vi-VN',
    timezone: 'Asia/Ho_Chi_Minh',
  };

  await assert.rejects(
    () => api.createGeneration(validPayload),
    (err) =>
      err.code === 'AI_INPUT_INVALID' &&
      err.httpStatus === 422 &&
      err.details?.some((d) => d.field === 'idempotencyKey')
  );
  await assert.rejects(
    () => api.cancelGeneration('gen-1', 1),
    (err) =>
      err.code === 'AI_INPUT_INVALID' &&
      err.httpStatus === 422 &&
      err.details?.some((d) => d.field === 'idempotencyKey')
  );
  await assert.rejects(
    () => api.retryGeneration('gen-1', 1),
    (err) =>
      err.code === 'AI_INPUT_INVALID' &&
      err.httpStatus === 422 &&
      err.details?.some((d) => d.field === 'idempotencyKey')
  );

  assert.equal(fakeClient.calls.length, 0);
});

test('fetchGenerationImage rejects absolute URL, protocol-relative //host URL, unrelated relative path, traversal, and query strings with zero HTTP calls', async () => {
  const fakeClient = createFakeHttpClient();
  const api = createAiCopilotApi(fakeClient);

  const rejectedUrls = [
    'https://other-host/api/v1/ai/organizer/generations/gen-1/images/img-1',
    '//other-host/ai/organizer/generations/gen-1/images/img-1',
    '/events/123',
    '/ai/organizer/generations/../admin/images/img-1',
    '/ai/organizer/generations/gen-1/images/img-1?token=leak',
  ];

  for (const badUrl of rejectedUrls) {
    await assert.rejects(
      () => api.fetchGenerationImage(badUrl),
      (err) =>
        err.code === 'AI_INPUT_INVALID' &&
        err.httpStatus === 422 &&
        err.details?.some((d) => d.field === 'url')
    );
  }

  assert.equal(fakeClient.calls.length, 0);
});

test('fetchGenerationImage accepts image meta url (1 arg) and rejects raw generation id (2-arg bug)', async () => {
  const fakeBlob = { size: 128, type: 'image/png' };
  const fakeClient = createFakeHttpClient({
    getHandler: async (url, config) => {
      assert.equal(url, '/ai/organizer/generations/gen-banner-1/images/img-1');
      assert.equal(config?.responseType, 'blob');
      return { status: 200, data: fakeBlob };
    },
  });
  const api = createAiCopilotApi(fakeClient);

  // Two-argument call passing (genId, imageId) must fail validation without hitting HTTP
  await assert.rejects(
    () => api.fetchGenerationImage('gen-banner-1', 'img-1'),
    (err) => err.code === 'AI_INPUT_INVALID' && err.httpStatus === 422
  );
  assert.equal(fakeClient.calls.length, 0);

  // Single-argument call with image meta url succeeds and hits the normalized gateway path
  const result = await api.fetchGenerationImage(
    '/api/v1/ai/organizer/generations/gen-banner-1/images/img-1'
  );
  assert.equal(result, fakeBlob);
  assert.equal(fakeClient.calls.length, 1);
  assert.equal(fakeClient.calls[0].url, '/ai/organizer/generations/gen-banner-1/images/img-1');
});

test('getCopilotQuota calls GET /ai/organizer/generations/quota and maps errors', async () => {
  const quota = { day: '2026-12-02', resetAt: '2026-12-02T17:00:00Z',
    text: { used: 2, limit: 30, remaining: 28 }, banner: { used: 1, limit: 5, remaining: 4 } };
  const http = createFakeHttpClient({ getHandler: () => ({ status: 200, data: quota }) });
  const api = createAiCopilotApi(http);
  assert.deepEqual(await api.getCopilotQuota(), quota);
  assert.equal(http.calls[0].url, '/ai/organizer/generations/quota');

  const failing = createFakeHttpClient({
    getHandler: () => { throw { response: { status: 503, data: { code: 'AI_DISABLED' } } }; },
  });
  await assert.rejects(createAiCopilotApi(failing).getCopilotQuota(), (err) => err.code === 'AI_DISABLED');
});
