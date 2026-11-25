import test from 'node:test';
import assert from 'node:assert/strict';

import { createAiHandoverApi } from './aiHandoverApi.js';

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
      return { status: 201, data: {} };
    },
  };
}

test('createHandover sends POST /chat/conversations/{id}/handover with Idempotency-Key and shareSummary:true', async () => {
  const fakeClient = createFakeHttpClient({
    postHandler: async () => ({
      status: 201,
      data: {
        operationId: 'op-uuid-1',
        sourceConversationId: 'conv-uuid-1',
        targetConversationId: 'conv-human-1',
        targetMessageId: 'msg-human-1',
        messageSent: true,
        status: 'DELIVERED',
        version: 2,
        errorCode: null,
      },
    }),
  });

  const api = createAiHandoverApi(fakeClient);
  const res = await api.createHandover(
    'conv-uuid-1',
    {
      eventId: 'evt-uuid-1',
      topic: 'TICKET_INFO',
      summary: 'Tôi cần hỗ trợ đổi vé',
    },
    'handover-key-001'
  );

  assert.equal(fakeClient.calls.length, 1);
  assert.equal(fakeClient.calls[0].method, 'POST');
  assert.equal(fakeClient.calls[0].url, '/chat/conversations/conv-uuid-1/handover');
  assert.deepEqual(fakeClient.calls[0].data, {
    eventId: 'evt-uuid-1',
    topic: 'TICKET_INFO',
    summary: 'Tôi cần hỗ trợ đổi vé',
    shareSummary: true,
  });
  assert.equal(fakeClient.calls[0].config?.headers?.['Idempotency-Key'], 'handover-key-001');

  assert.equal(res.operationId, 'op-uuid-1');
  assert.equal(res.targetConversationId, 'conv-human-1');
  assert.equal(res.messageSent, true);
  assert.equal(res.status, 'DELIVERED');
});

test('createHandover rejects without calling httpClient when shareSummary is false (no consent)', async () => {
  const fakeClient = createFakeHttpClient();
  const api = createAiHandoverApi(fakeClient);

  await assert.rejects(
    () =>
      api.createHandover(
        'conv-uuid-1',
        {
          eventId: 'evt-uuid-1',
          topic: 'OTHER',
          summary: 'Cần hỗ trợ',
          shareSummary: false,
        },
        'handover-key-002'
      ),
    (err) => err.code === 'AI_INPUT_INVALID' && err.httpStatus === 422
  );

  assert.equal(fakeClient.calls.length, 0);
});

test('getHandover sends GET /chat/conversations/{id}/handovers/{operationId}', async () => {
  const fakeClient = createFakeHttpClient({
    getHandler: async () => ({
      status: 200,
      data: {
        operationId: 'op-uuid-1',
        sourceConversationId: 'conv-uuid-1',
        targetConversationId: 'conv-human-1',
        targetMessageId: null,
        messageSent: false,
        status: 'CONVERSATION_CREATED',
        version: 1,
        errorCode: null,
      },
    }),
  });

  const api = createAiHandoverApi(fakeClient);
  const res = await api.getHandover('conv-uuid-1', 'op-uuid-1');

  assert.equal(fakeClient.calls.length, 1);
  assert.equal(fakeClient.calls[0].method, 'GET');
  assert.equal(fakeClient.calls[0].url, '/chat/conversations/conv-uuid-1/handovers/op-uuid-1');
  assert.equal(res.messageSent, false);
  assert.equal(res.status, 'CONVERSATION_CREATED');
});

test('maps 422 AI_INPUT_INVALID, 409 HANDOVER_UNAVAILABLE, 409 IDEMPOTENCY_CONFLICT, 429 PRE_SALE_DAILY_LIMIT, and 401 via aiErrors', async () => {
  const cases = [
    { status: 422, code: 'AI_INPUT_INVALID', expectedCode: 'AI_INPUT_INVALID' },
    { status: 409, code: 'HANDOVER_UNAVAILABLE', expectedCode: 'HANDOVER_UNAVAILABLE' },
    { status: 409, code: 'IDEMPOTENCY_CONFLICT', expectedCode: 'IDEMPOTENCY_CONFLICT' },
    { status: 429, code: 'PRE_SALE_DAILY_LIMIT', expectedCode: 'PRE_SALE_DAILY_LIMIT' },
    { status: 401, code: 'AUTHENTICATION_REQUIRED', expectedCode: 'AUTHENTICATION_REQUIRED' },
  ];

  for (const c of cases) {
    const fakeClient = createFakeHttpClient({
      postHandler: async () => {
        const err = new Error('Server error');
        err.response = { status: c.status, data: { code: c.code } };
        throw err;
      },
    });
    const api = createAiHandoverApi(fakeClient);

    await assert.rejects(
      () =>
        api.createHandover(
          'conv-uuid-1',
          { eventId: 'evt-1', topic: 'OTHER', summary: 'Hỗ trợ' },
          'handover-key-err'
        ),
      (err) => err.code === c.expectedCode && err.httpStatus === c.status
    );
  }
});
