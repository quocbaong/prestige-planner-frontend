import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import {
  AI_KNOWLEDGE_ENCRYPTION_UNAVAILABLE,
  createAiKnowledgeApi,
} from './aiKnowledgeApi.js';
import { isValidIdempotencyKey } from './aiChatApi.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

function loadFixture(filename) {
  const filePath = join(__dirname, '__fixtures__', filename);
  const raw = readFileSync(filePath, 'utf-8');
  return JSON.parse(raw.replace(/^\uFEFF/, ''));
}

function createFakeHttpClient({ getHandler, postHandler, deleteHandler } = {}) {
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
    async delete(url, config) {
      calls.push({ method: 'DELETE', url, config });
      if (typeof deleteHandler === 'function') {
        return deleteHandler(url, config);
      }
      return { status: 204, data: undefined };
    },
  };
}

test('loads and validates shapes of all 7 knowledge/citation contract fixtures (not live integration)', () => {
  const summary = loadFixture('document-summary.example.json');
  assert.equal(summary.scope, 'PLATFORM_PUBLIC');
  assert.equal(summary.approvalStatus, 'APPROVED');
  assert.equal(summary.indexStatus, 'READY');
  assert.equal(typeof summary.review?.canReview, 'boolean');
  assert.equal(typeof summary.review?.selfReviewException, 'boolean');
  assert.equal('ownerRef' in summary, false);
  assert.equal('text' in summary, false);
  assert.equal('checksum' in summary, false);
  assert.equal('reviewReason' in summary, false);

  const detail = loadFixture('document-detail.example.json');
  assert.equal(typeof detail.text, 'string');
  assert.equal(typeof detail.ownerRef, 'string');
  assert.equal(typeof detail.checksum, 'string');
  assert.equal(detail.review.canReview, true);
  assert.equal(detail.review.selfReviewException, true);

  const job = loadFixture('knowledge-job.example.json');
  assert.equal(job.status, 'QUEUED');
  assert.equal(job.documentVersion, 1);

  const reindex = loadFixture('reindex-accepted.example.json');
  assert.equal(reindex.status, 'QUEUED');
  assert.equal(typeof reindex.jobId, 'string');

  const withdrawn = loadFixture('citation-withdrawn.example.json');
  assert.equal(withdrawn.availability, 'WITHDRAWN');
  assert.equal('excerpt' in withdrawn, false);

  const historyCitations = loadFixture('ai-history-citations.example.json');
  assert.equal(historyCitations.payload.outcome, 'ANSWERED');
  assert.equal(historyCitations.payload.citations.length, 1);
  assert.equal(historyCitations.payload.citations[0].availability, 'AVAILABLE');

  const insufficient = loadFixture('ai-answer-insufficient-evidence.example.json');
  assert.equal(insufficient.outcome, 'INSUFFICIENT_EVIDENCE');
  assert.deepEqual(insufficient.citations, []);
  assert.deepEqual(insufficient.cards, []);
});

test('createAiKnowledgeApi requires httpClient with get, post, and delete methods', () => {
  assert.throws(() => createAiKnowledgeApi(null), /httpClient with get\(\), post\(\), and delete\(\)/);
  assert.throws(() => createAiKnowledgeApi({ get() {}, post() {} }), /httpClient with get\(\), post\(\), and delete\(\)/);
});

test('when aiEnabled is false (or omitted), every method throws AI_DISABLED without any network call', async () => {
  const fakeClient = createFakeHttpClient();
  const api = createAiKnowledgeApi(fakeClient);

  const invocations = [
    () => api.createDocument({
      title: 'FAQ',
      sourceType: 'PLATFORM_FAQ',
      scope: 'PLATFORM_PUBLIC',
      text: 'Content',
      locale: 'vi-VN',
    }, 'k1'),
    () => api.listDocuments(),
    () => api.getDocument('doc-1'),
    () => api.createVersion('doc-1', {
      expectedVersion: 1,
      title: 'FAQ v2',
      text: 'Updated',
      locale: 'vi-VN',
    }, 'k2'),
    () => api.submitVersion('doc-1', 1, { expectedVersion: 1 }, 'k3'),
    () => api.reviewVersion('doc-1', 1, {
      expectedVersion: 2,
      decision: 'APPROVE',
      reason: 'Approved after policy review',
    }, 'k4'),
    () => api.activateVersion('doc-1', 1, { expectedVersion: 3 }, 'k5'),
    () => api.withdrawVersion('doc-1', 1, { expectedVersion: 4, reason: 'Outdated' }, 'k6'),
    () => api.reindex('doc-1', { documentVersion: 1, expectedVersion: 4 }, 'k7'),
    () => api.deleteDocument('doc-1', 4),
    () => api.getJob('job-1'),
  ];

  for (const call of invocations) {
    await assert.rejects(call, (err) => {
      assert.equal(err.code, 'AI_DISABLED');
      assert.equal(err.httpStatus, 503);
      return true;
    });
  }

  assert.equal(fakeClient.calls.length, 0);
});

test('createDocument sends POST /ai/knowledge/documents with Idempotency-Key and body', async () => {
  const detailFixture = loadFixture('document-detail.example.json');
  const fakeClient = createFakeHttpClient({
    postHandler: async (url, data, config) => {
      assert.equal(url, '/ai/knowledge/documents');
      assert.equal(config?.headers?.['Idempotency-Key'], 'doc-create-1');
      assert.deepEqual(data, {
        title: 'FAQ',
        sourceType: 'EVENT_FAQ',
        scope: 'EVENT_PUBLIC',
        eventId: 'evt-123',
        text: 'Event policy text.',
        locale: 'vi-VN',
        effectiveFrom: '2026-11-01T00:00:00Z',
        effectiveTo: '2026-12-01T00:00:00Z',
      });
      return { status: 201, data: detailFixture };
    },
  });

  const api = createAiKnowledgeApi(fakeClient, { aiEnabled: true });
  const result = await api.createDocument({
    title: 'FAQ',
    sourceType: 'EVENT_FAQ',
    scope: 'EVENT_PUBLIC',
    eventId: 'evt-123',
    text: 'Event policy text.',
    locale: 'vi-VN',
    effectiveFrom: '2026-11-01T00:00:00Z',
    effectiveTo: '2026-12-01T00:00:00Z',
  }, 'doc-create-1');

  assert.deepEqual(result, detailFixture);
  assert.equal(fakeClient.calls.length, 1);
  assert.equal(fakeClient.calls[0].method, 'POST');
});

test('createDocument auto-generates valid Idempotency-Key when omitted', async () => {
  const fakeClient = createFakeHttpClient({
    postHandler: async (_url, _data, config) => {
      const headerKey = config?.headers?.['Idempotency-Key'];
      assert.equal(isValidIdempotencyKey(headerKey), true);
      return { status: 201, data: { id: 'doc-1' } };
    },
  });

  const api = createAiKnowledgeApi(fakeClient, { aiEnabled: true });
  await api.createDocument({
    title: 'FAQ',
    sourceType: 'PLATFORM_FAQ',
    scope: 'PLATFORM_PUBLIC',
    text: 'Platform FAQ.',
    locale: 'en-US',
  });

  assert.equal(fakeClient.calls.length, 1);
});

test('listDocuments sends GET /ai/knowledge/documents with query params', async () => {
  const summaryFixture = loadFixture('document-summary.example.json');
  const fakeClient = createFakeHttpClient({
    getHandler: async (url, config) => {
      assert.equal(url, '/ai/knowledge/documents');
      assert.deepEqual(config?.params, {
        scope: 'EVENT_PUBLIC',
        eventId: 'evt-1',
        status: 'APPROVED',
        cursor: 'cur-1',
        limit: 20,
      });
      return {
        status: 200,
        data: { items: [summaryFixture], hasMore: false, nextCursor: null },
      };
    },
  });

  const api = createAiKnowledgeApi(fakeClient, { aiEnabled: true });
  const result = await api.listDocuments({
    scope: 'EVENT_PUBLIC',
    eventId: 'evt-1',
    status: 'APPROVED',
    cursor: 'cur-1',
    limit: 20,
  });

  assert.equal(result.items.length, 1);
  assert.equal(result.items[0].review.canReview, false);
});

test('getDocument sends GET /ai/knowledge/documents/{id} with optional documentVersion', async () => {
  const detailFixture = loadFixture('document-detail.example.json');
  const fakeClient = createFakeHttpClient({
    getHandler: async (url, config) => {
      assert.equal(url, '/ai/knowledge/documents/doc-1');
      assert.deepEqual(config?.params, { documentVersion: 2 });
      return { status: 200, data: detailFixture };
    },
  });

  const api = createAiKnowledgeApi(fakeClient, { aiEnabled: true });
  const result = await api.getDocument('doc-1', { documentVersion: 2 });
  assert.deepEqual(result, detailFixture);
});

test('version lifecycle methods send exact POST paths, headers, and bodies', async () => {
  const detailFixture = loadFixture('document-detail.example.json');
  const reindexFixture = loadFixture('reindex-accepted.example.json');
  const fakeClient = createFakeHttpClient({
    postHandler: async (_url) => {
      if (_url.endsWith('/reindex')) {
        return { status: 202, data: reindexFixture };
      }
      return { status: 200, data: detailFixture };
    },
  });

  const api = createAiKnowledgeApi(fakeClient, { aiEnabled: true });

  await api.createVersion('doc-1', {
    expectedVersion: 1,
    title: 'New Title',
    text: 'New Text',
    locale: 'vi-VN',
  }, 'key-v2');

  await api.submitVersion('doc-1', 2, { expectedVersion: 2 }, 'key-sub');
  await api.reviewVersion('doc-1', 2, {
    expectedVersion: 3,
    decision: 'REJECT',
    reason: 'Needs clearer refund deadline wording.',
  }, 'key-rev');
  await api.activateVersion('doc-1', 2, { expectedVersion: 4 }, 'key-act');
  await api.withdrawVersion('doc-1', 2, {
    expectedVersion: 5,
    reason: 'Superseded by new policy',
  }, 'key-wd');
  const reindexResult = await api.reindex('doc-1', {
    documentVersion: 2,
    expectedVersion: 5,
  }, 'key-reidx');

  assert.deepEqual(reindexResult, reindexFixture);
  assert.equal(fakeClient.calls.length, 6);

  assert.deepEqual(fakeClient.calls[0], {
    method: 'POST',
    url: '/ai/knowledge/documents/doc-1/versions',
    data: { expectedVersion: 1, title: 'New Title', text: 'New Text', locale: 'vi-VN' },
    config: { headers: { 'Idempotency-Key': 'key-v2' } },
  });
  assert.deepEqual(fakeClient.calls[1], {
    method: 'POST',
    url: '/ai/knowledge/documents/doc-1/versions/2/submit',
    data: { expectedVersion: 2 },
    config: { headers: { 'Idempotency-Key': 'key-sub' } },
  });
  assert.deepEqual(fakeClient.calls[2], {
    method: 'POST',
    url: '/ai/knowledge/documents/doc-1/versions/2/review',
    data: {
      expectedVersion: 3,
      decision: 'REJECT',
      reason: 'Needs clearer refund deadline wording.',
    },
    config: { headers: { 'Idempotency-Key': 'key-rev' } },
  });
  assert.deepEqual(fakeClient.calls[3], {
    method: 'POST',
    url: '/ai/knowledge/documents/doc-1/versions/2/activate',
    data: { expectedVersion: 4 },
    config: { headers: { 'Idempotency-Key': 'key-act' } },
  });
  assert.deepEqual(fakeClient.calls[4], {
    method: 'POST',
    url: '/ai/knowledge/documents/doc-1/versions/2/withdraw',
    data: { expectedVersion: 5, reason: 'Superseded by new policy' },
    config: { headers: { 'Idempotency-Key': 'key-wd' } },
  });
  assert.deepEqual(fakeClient.calls[5], {
    method: 'POST',
    url: '/ai/knowledge/documents/doc-1/reindex',
    data: { documentVersion: 2, expectedVersion: 5 },
    config: { headers: { 'Idempotency-Key': 'key-reidx' } },
  });
});

test('deleteDocument and getJob send exact DELETE and GET requests', async () => {
  const jobFixture = loadFixture('knowledge-job.example.json');
  const seenKeys = [];
  const fakeClient = createFakeHttpClient({
    deleteHandler: async (url, config) => {
      assert.equal(url, '/ai/knowledge/documents/doc-1');
      assert.deepEqual(config?.params, { expectedVersion: 3 });
      const headerKey = config?.headers?.['Idempotency-Key'];
      assert.equal(isValidIdempotencyKey(headerKey), true);
      seenKeys.push(headerKey);
      return { status: 204, data: undefined };
    },
    getHandler: async (url) => {
      assert.equal(url, '/ai/knowledge/jobs/job-1');
      return { status: 200, data: jobFixture };
    },
  });

  const api = createAiKnowledgeApi(fakeClient, { aiEnabled: true });
  await api.deleteDocument('doc-1', 3);
  await api.deleteDocument('doc-1', 3, 'key-del');
  const job = await api.getJob('job-1');

  assert.equal(seenKeys.length, 2);
  assert.equal(seenKeys[1], 'key-del');
  assert.deepEqual(job, jobFixture);
  assert.equal(fakeClient.calls.length, 3);
});

test('client-side validation rejects invalid inputs and unknown fields before any network call', async () => {
  const fakeClient = createFakeHttpClient();
  const api = createAiKnowledgeApi(fakeClient, { aiEnabled: true });

  const invalidCalls = [
    // title bounds (1..255)
    () => api.createDocument({
      title: '',
      sourceType: 'PLATFORM_FAQ',
      scope: 'PLATFORM_PUBLIC',
      text: 'ok',
      locale: 'vi-VN',
    }, 'k1'),
    () => api.createDocument({
      title: 'a'.repeat(256),
      sourceType: 'PLATFORM_FAQ',
      scope: 'PLATFORM_PUBLIC',
      text: 'ok',
      locale: 'vi-VN',
    }, 'k1'),
    // text bounds (1..100000)
    () => api.createDocument({
      title: 'FAQ',
      sourceType: 'PLATFORM_FAQ',
      scope: 'PLATFORM_PUBLIC',
      text: 'a'.repeat(100001),
      locale: 'vi-VN',
    }, 'k1'),
    // eventId forbidden for PLATFORM_PUBLIC
    () => api.createDocument({
      title: 'FAQ',
      sourceType: 'PLATFORM_FAQ',
      scope: 'PLATFORM_PUBLIC',
      eventId: 'evt-1',
      text: 'ok',
      locale: 'vi-VN',
    }, 'k1'),
    // eventId required for EVENT_*
    () => api.createDocument({
      title: 'FAQ',
      sourceType: 'EVENT_FAQ',
      scope: 'EVENT_PUBLIC',
      text: 'ok',
      locale: 'vi-VN',
    }, 'k1'),
    // effectiveFrom >= effectiveTo
    () => api.createDocument({
      title: 'FAQ',
      sourceType: 'PLATFORM_FAQ',
      scope: 'PLATFORM_PUBLIC',
      text: 'ok',
      locale: 'vi-VN',
      effectiveFrom: '2026-12-01T00:00:00Z',
      effectiveTo: '2026-11-01T00:00:00Z',
    }, 'k1'),
    // unknown field
    () => api.createDocument({
      title: 'FAQ',
      sourceType: 'PLATFORM_FAQ',
      scope: 'PLATFORM_PUBLIC',
      text: 'ok',
      locale: 'vi-VN',
      extraField: 'nope',
    }, 'k1'),
    // invalid idempotency key
    () => api.createDocument({
      title: 'FAQ',
      sourceType: 'PLATFORM_FAQ',
      scope: 'PLATFORM_PUBLIC',
      text: 'ok',
      locale: 'vi-VN',
    }, 'invalid key with spaces'),
    // listDocuments limit 1..50 and unknown field
    () => api.listDocuments({ limit: 0 }),
    () => api.listDocuments({ limit: 51 }),
    () => api.listDocuments({ unknown: 'x' }),
    // reviewVersion reason 10..1000
    () => api.reviewVersion('doc-1', 1, {
      expectedVersion: 1,
      decision: 'APPROVE',
      reason: 'too short',
    }, 'k1'),
    () => api.reviewVersion('doc-1', 1, {
      expectedVersion: 1,
      decision: 'APPROVE',
      reason: 'a'.repeat(1001),
    }, 'k1'),
  ];

  for (const call of invalidCalls) {
    await assert.rejects(call, (err) => {
      assert.equal(err.code, 'AI_INPUT_INVALID');
      assert.equal(err.httpStatus, 422);
      return true;
    });
  }

  assert.equal(fakeClient.calls.length, 0);
});

test('maps 409 VERSION_CONFLICT, 422, 429 Retry-After, 503, and AI_KNOWLEDGE_ENCRYPTION_UNAVAILABLE', async () => {
  const errorCases = [
    {
      raw: { response: { status: 409, data: { code: 'VERSION_CONFLICT', message: 'raw conflict' } } },
      expectedCode: 'VERSION_CONFLICT',
      expectedStatus: 409,
    },
    {
      raw: { response: { status: 422, data: { code: 'AI_INPUT_INVALID', details: [{ field: 'title', reason: 'BAD' }] } } },
      expectedCode: 'AI_INPUT_INVALID',
      expectedStatus: 422,
    },
    {
      raw: { response: { status: 429, headers: { 'retry-after': '30' }, data: { code: 'AI_QUOTA_EXCEEDED' } } },
      expectedCode: 'AI_QUOTA_EXCEEDED',
      expectedStatus: 429,
      expectedRetryAfter: 30,
    },
    {
      raw: { response: { status: 503, data: { code: 'AI_DISABLED' } } },
      expectedCode: 'AI_DISABLED',
      expectedStatus: 503,
    },
    {
      raw: { response: { status: 503, data: { code: AI_KNOWLEDGE_ENCRYPTION_UNAVAILABLE } } },
      expectedCode: AI_KNOWLEDGE_ENCRYPTION_UNAVAILABLE,
      expectedStatus: 503,
    },
  ];

  for (const tc of errorCases) {
    const fakeClient = createFakeHttpClient({
      getHandler: async () => {
        throw tc.raw;
      },
    });
    const api = createAiKnowledgeApi(fakeClient, { aiEnabled: true });

    await assert.rejects(() => api.getJob('job-1'), (err) => {
      assert.equal(err.code, tc.expectedCode);
      assert.equal(err.httpStatus, tc.expectedStatus);
      assert.ok(err.userMessage && err.userMessage.length > 0);
      if (tc.expectedRetryAfter !== undefined) {
        assert.equal(err.retryAfter, tc.expectedRetryAfter);
      }
      return true;
    });
  }
});
