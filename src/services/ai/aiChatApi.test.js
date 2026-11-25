import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import { createAiChatApi, mapAiMessage } from './aiChatApi.js';
import { aiConversationReducer, createInitialConversationState, AI_STORE_ACTIONS } from './aiConversationStore.js';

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

test('loads and verifies all 7 contract fixtures', () => {
  const sendMsg = loadFixture('ai-send-message.example.json');
  assert.equal(sendMsg.clientMessageId, '9e6d5804-7c2b-44b2-af36-b2c148ad6bf6');
  assert.equal(sendMsg.kind, 'TEXT');
  assert.equal(sendMsg.body, 'Sự kiện này có cho đổi vé không?');

  const statusFailed = loadFixture('ai-status-failed.example.json');
  assert.equal(statusFailed.status, 'FAILED');
  assert.equal(statusFailed.errorCode, 'AI_PROVIDER_UNAVAILABLE');
  assert.equal(statusFailed.retryable, true);

  const termCancelled = loadFixture('terminal-cancelled.example.json');
  assert.equal(termCancelled.status, 'CANCELLED');
  assert.equal(termCancelled.errorCode, 'AI_CANCELLED');
  assert.equal(termCancelled.retryable, false);

  const historyRedacted = loadFixture('history-redacted.example.json');
  assert.equal(historyRedacted.sender_role, 'AI_ASSISTANT');
  assert.equal(historyRedacted.body, null);
  assert.equal(historyRedacted.payload, null);
  assert.equal(historyRedacted.contentStatus, 'REDACTED');

  const quotaExceeded = loadFixture('ai-quota-exceeded.example.json');
  assert.equal(quotaExceeded.code, 'AI_QUOTA_EXCEEDED');

  const idempConflict = loadFixture('idempotency-conflict.example.json');
  assert.equal(idempConflict.code, 'IDEMPOTENCY_CONFLICT');

  const resultCommitted = loadFixture('ai-result-already-committed.example.json');
  assert.equal(resultCommitted.code, 'AI_RESULT_ALREADY_COMMITTED');
});

test('createAiChatApi requires httpClient with get and post methods', () => {
  assert.throws(() => createAiChatApi(null), /httpClient with get\(\) and post\(\) methods is required/);
  assert.throws(() => createAiChatApi({ get() {} }), /httpClient with get\(\) and post\(\) methods is required/);
  assert.throws(() => createAiChatApi({ post() {} }), /httpClient with get\(\) and post\(\) methods is required/);
});

test('createConversation calls POST /chat/ai/conversations with body and Idempotency-Key header', async () => {
  const fakeClient = createFakeHttpClient({
    postHandler: async (url, data, config) => {
      assert.equal(url, '/chat/ai/conversations');
      assert.deepEqual(data, {
        context: { type: 'EVENT', eventId: 'event-uuid-1' },
        locale: 'vi-VN',
      });
      assert.equal(config?.headers?.['Idempotency-Key'], 'idemp-key-conv-01');
      return {
        status: 201,
        data: {
          id: 'conv-uuid-1',
          type: 'AI_CHAT',
          context: data.context,
          locale: data.locale,
          aiLifecycle: 'OPEN',
          version: 1,
        },
      };
    },
  });

  const client = createAiChatApi(fakeClient);
  const result = await client.createConversation(
    {
      context: { type: 'EVENT', eventId: 'event-uuid-1' },
      locale: 'vi-VN',
    },
    'idemp-key-conv-01'
  );

  assert.equal(result.id, 'conv-uuid-1');
  assert.equal(result.type, 'AI_CHAT');
  assert.equal(fakeClient.calls.length, 1);
  assert.equal(fakeClient.calls[0].method, 'POST');
  assert.equal(fakeClient.calls[0].url, '/chat/ai/conversations');
});

test('createConversation works with default empty params and without idempotency key', async () => {
  const fakeClient = createFakeHttpClient({
    postHandler: async (url, data, config) => {
      assert.deepEqual(data, {});
      assert.equal(config, undefined);
      return { status: 201, data: { id: 'conv-2', type: 'AI_CHAT' } };
    },
  });

  const client = createAiChatApi(fakeClient);
  const result = await client.createConversation();
  assert.equal(result.id, 'conv-2');
  assert.equal(fakeClient.calls.length, 1);
});

test('listAiConversations calls GET /chat/conversations with type AI_CHAT, limit, and cursor params', async () => {
  const fakeClient = createFakeHttpClient({
    getHandler: async (url, config) => {
      assert.equal(url, '/chat/conversations');
      assert.deepEqual(config?.params, {
        type: 'AI_CHAT',
        limit: 15,
        cursor: 'cursor-token-abc',
      });
      return {
        status: 200,
        data: {
          conversations: [{ id: 'conv-1', type: 'AI_CHAT' }],
          hasMore: false,
          nextCursor: null,
        },
      };
    },
  });

  const client = createAiChatApi(fakeClient);
  const result = await client.listAiConversations({ limit: 15, cursor: 'cursor-token-abc' });

  assert.equal(result.conversations.length, 1);
  assert.equal(fakeClient.calls.length, 1);
  assert.equal(fakeClient.calls[0].method, 'GET');
});

test('getConversation calls GET /chat/conversations/{id}', async () => {
  const fakeClient = createFakeHttpClient({
    getHandler: async (url) => {
      assert.equal(url, '/chat/conversations/conv-123');
      return {
        status: 200,
        data: {
          conversation: { id: 'conv-123', type: 'AI_CHAT', version: 1 },
          participants: [{ user_id: 'user-1', role: 'ATTENDEE' }],
          activeAiRun: null,
        },
      };
    },
  });

  const client = createAiChatApi(fakeClient);
  const result = await client.getConversation('conv-123');

  assert.equal(result.conversation.id, 'conv-123');
  assert.equal(fakeClient.calls.length, 1);
  assert.equal(fakeClient.calls[0].method, 'GET');
});

test('getConversation validates id parameter', async () => {
  const fakeClient = createFakeHttpClient();
  const client = createAiChatApi(fakeClient);

  await assert.rejects(
    async () => client.getConversation(''),
    (err) => {
      assert.equal(err.code, 'AI_INPUT_INVALID');
      assert.equal(err.httpStatus, 422);
      return true;
    }
  );
  assert.equal(fakeClient.calls.length, 0);
});

test('listMessages calls GET /chat/conversations/{id}/messages with seq params as strings', async () => {
  const fakeClient = createFakeHttpClient({
    getHandler: async (url, config) => {
      assert.equal(url, '/chat/conversations/conv-123/messages');
      assert.strictEqual(config?.params?.beforeSeq, '50');
      assert.strictEqual(config?.params?.sinceSeq, '10');
      assert.strictEqual(config?.params?.limit, 25);
      return {
        status: 200,
        data: {
          messages: [],
          hasMore: false,
        },
      };
    },
  });

  const client = createAiChatApi(fakeClient);
  // Passing numbers for beforeSeq and sinceSeq: MUST be converted to strings
  const result = await client.listMessages('conv-123', {
    beforeSeq: 50,
    sinceSeq: 10,
    limit: 25,
  });

  assert.deepEqual(result.messages, []);
  assert.equal(fakeClient.calls.length, 1);
});

test('sendMessage calls POST /chat/conversations/{id}/messages with TEXT kind and returns replayed flag for 201 vs 200', async () => {
  const sendFixture = loadFixture('ai-send-message.example.json');

  let callCount = 0;
  const fakeClient = createFakeHttpClient({
    postHandler: async (url, data) => {
      assert.equal(url, '/chat/conversations/conv-123/messages');
      assert.equal(data.clientMessageId, sendFixture.clientMessageId);
      assert.equal(data.kind, 'TEXT');
      assert.equal(data.body, sendFixture.body);

      callCount += 1;
      const status = callCount === 1 ? 201 : 200;
      return {
        status,
        data: {
          message: {
            id: 'msg-uuid-1',
            conversation_id: 'conv-123',
            seq: '1',
            client_message_id: data.clientMessageId,
            kind: 'TEXT',
            body: data.body,
          },
          aiRun: {
            id: 'run-uuid-1',
            turnId: 'turn-uuid-1',
            attempt: 1,
            status: 'QUEUED',
          },
          correlationId: 'corr-123',
        },
      };
    },
  });

  const client = createAiChatApi(fakeClient);

  // First call: 201 Created -> replayed === false
  const res1 = await client.sendMessage('conv-123', {
    clientMessageId: sendFixture.clientMessageId,
    body: sendFixture.body,
  });
  assert.equal(res1.replayed, false);
  assert.equal(res1.message.id, 'msg-uuid-1');
  assert.equal(res1.aiRun.status, 'QUEUED');
  assert.equal(res1.correlationId, 'corr-123');

  // Second call with same clientMessageId (replay): 200 OK -> replayed === true
  const res2 = await client.sendMessage('conv-123', {
    clientMessageId: sendFixture.clientMessageId,
    body: sendFixture.body,
  });
  assert.equal(res2.replayed, true);
  assert.equal(res2.message.id, 'msg-uuid-1');
  assert.equal(res2.aiRun.status, 'QUEUED');
});

test('getRun calls GET /chat/conversations/{id}/ai-runs/{runId}', async () => {
  const fakeClient = createFakeHttpClient({
    getHandler: async (url) => {
      assert.equal(url, '/chat/conversations/conv-123/ai-runs/run-999');
      return {
        status: 200,
        data: {
          id: 'run-999',
          turnId: 'turn-123',
          attempt: 1,
          status: 'RUNNING',
          version: 2,
        },
      };
    },
  });

  const client = createAiChatApi(fakeClient);
  const result = await client.getRun('conv-123', 'run-999');

  assert.equal(result.id, 'run-999');
  assert.equal(result.status, 'RUNNING');
  assert.equal(fakeClient.calls.length, 1);
});

test('retryRun calls POST /chat/conversations/{id}/ai-runs/{runId}/retry with expectedVersion and Idempotency-Key (202)', async () => {
  const fakeClient = createFakeHttpClient({
    postHandler: async (url, data, config) => {
      assert.equal(url, '/chat/conversations/conv-123/ai-runs/run-999/retry');
      assert.deepEqual(data, { expectedVersion: 2 });
      assert.equal(config?.headers?.['Idempotency-Key'], 'retry-idemp-key-1');
      return {
        status: 202,
        data: {
          id: 'run-1000',
          turnId: 'turn-123',
          attempt: 2,
          status: 'QUEUED',
          version: 1,
        },
      };
    },
  });

  const client = createAiChatApi(fakeClient);
  const result = await client.retryRun('conv-123', 'run-999', 2, 'retry-idemp-key-1');

  assert.equal(result.id, 'run-1000');
  assert.equal(result.attempt, 2);
  assert.equal(fakeClient.calls.length, 1);
  assert.equal(fakeClient.calls[0].method, 'POST');
});

test('cancelRun calls POST /chat/conversations/{id}/ai-runs/{runId}/cancel with expectedVersion and Idempotency-Key', async () => {
  const termCancelled = loadFixture('terminal-cancelled.example.json');
  const fakeClient = createFakeHttpClient({
    postHandler: async (url, data, config) => {
      assert.equal(url, '/chat/conversations/conv-123/ai-runs/run-999/cancel');
      assert.deepEqual(data, { expectedVersion: 1 });
      assert.equal(config?.headers?.['Idempotency-Key'], 'cancel-idemp-key-1');
      return {
        status: 200,
        data: termCancelled,
      };
    },
  });

  const client = createAiChatApi(fakeClient);
  const result = await client.cancelRun('conv-123', 'run-999', 1, 'cancel-idemp-key-1');

  assert.equal(result.status, 'CANCELLED');
  assert.equal(result.errorCode, 'AI_CANCELLED');
  assert.equal(fakeClient.calls.length, 1);
});

test('archiveConversation calls POST /chat/ai/conversations/{id}/archive with expectedVersion and Idempotency-Key', async () => {
  const fakeClient = createFakeHttpClient({
    postHandler: async (url, data, config) => {
      assert.equal(url, '/chat/ai/conversations/conv-123/archive');
      assert.deepEqual(data, { expectedVersion: 4 });
      assert.equal(config?.headers?.['Idempotency-Key'], 'archive-key-99');
      return {
        status: 200,
        data: {
          id: 'conv-123',
          aiLifecycle: 'ARCHIVED',
          version: 5,
        },
      };
    },
  });

  const client = createAiChatApi(fakeClient);
  const result = await client.archiveConversation('conv-123', 4, 'archive-key-99');

  assert.equal(result.aiLifecycle, 'ARCHIVED');
  assert.equal(result.version, 5);
  assert.equal(fakeClient.calls.length, 1);
});

test('429 response maps to code AI_QUOTA_EXCEEDED with retryAfter seconds from Retry-After header and no raw server text', async () => {
  const fakeClient = createFakeHttpClient({
    postHandler: async () => {
      const err = new Error('Request failed with status code 429');
      err.response = {
        status: 429,
        headers: {
          'retry-after': '45',
        },
        data: {
          code: 'AI_QUOTA_EXCEEDED',
          message: 'Raw internal server error message that must not leak to user',
          details: [{ field: 'quota', reason: 'DAILY_RUN_LIMIT' }],
        },
      };
      throw err;
    },
  });

  const client = createAiChatApi(fakeClient);

  await assert.rejects(
    async () => client.sendMessage('conv-123', { clientMessageId: 'id-1', body: 'hello' }),
    (err) => {
      assert.equal(err.name, 'AiApiError');
      assert.equal(err.code, 'AI_QUOTA_EXCEEDED');
      assert.equal(err.httpStatus, 429);
      assert.equal(err.retryAfter, 45);
      // Raw server text MUST NOT leak
      assert.doesNotMatch(err.message, /Raw internal server error/);
      assert.equal(typeof err.userMessage, 'string');
      assert.equal(err.keepDraft, true);
      return true;
    }
  );
});

test('409 response with IDEMPOTENCY_CONFLICT maps to contract code without raw server text', async () => {
  const idempFixture = loadFixture('idempotency-conflict.example.json');
  const fakeClient = createFakeHttpClient({
    postHandler: async () => {
      const err = new Error('Conflict');
      err.response = {
        status: 409,
        data: {
          ...idempFixture,
          message: 'Internal DB constraint violation key mismatch',
        },
      };
      throw err;
    },
  });

  const client = createAiChatApi(fakeClient);

  await assert.rejects(
    async () => client.sendMessage('conv-123', { clientMessageId: 'id-1', body: 'hello' }),
    (err) => {
      assert.equal(err.name, 'AiApiError');
      assert.equal(err.code, 'IDEMPOTENCY_CONFLICT');
      assert.equal(err.httpStatus, 409);
      assert.doesNotMatch(err.message, /Internal DB constraint/);
      assert.equal(err.keepDraft, true);
      return true;
    }
  );
});

test('409 response with AI_RESULT_ALREADY_COMMITTED maps to contract code without raw server text', async () => {
  const committedFixture = loadFixture('ai-result-already-committed.example.json');
  const fakeClient = createFakeHttpClient({
    postHandler: async () => {
      const err = new Error('Already committed');
      err.response = {
        status: 409,
        data: {
          ...committedFixture,
          message: 'CAS race: result won before cancel commit',
        },
      };
      throw err;
    },
  });

  const client = createAiChatApi(fakeClient);

  await assert.rejects(
    async () => client.cancelRun('conv-123', 'run-1', 1, 'key-1'),
    (err) => {
      assert.equal(err.code, 'AI_RESULT_ALREADY_COMMITTED');
      assert.equal(err.httpStatus, 409);
      assert.doesNotMatch(err.message, /CAS race/);
      return true;
    }
  );
});

test('409 contract codes map to AI_TURN_IN_PROGRESS, CONVERSATION_ARCHIVED, VERSION_CONFLICT', async () => {
  const codes = ['AI_TURN_IN_PROGRESS', 'CONVERSATION_ARCHIVED', 'VERSION_CONFLICT'];

  for (const code of codes) {
    const fakeClient = createFakeHttpClient({
      postHandler: async () => {
        const err = new Error('Conflict error');
        err.response = {
          status: 409,
          data: {
            code,
            message: `Raw backend explanation for ${code}`,
          },
        };
        throw err;
      },
    });

    const client = createAiChatApi(fakeClient);
    await assert.rejects(
      async () => client.sendMessage('conv-1', { clientMessageId: 'id-1', body: 'test' }),
      (err) => {
        assert.equal(err.code, code);
        assert.equal(err.httpStatus, 409);
        assert.doesNotMatch(err.message, /Raw backend explanation/);
        return true;
      }
    );
  }
});

test('422 response maps to AI_INPUT_INVALID without raw server text', async () => {
  const fakeClient = createFakeHttpClient({
    postHandler: async () => {
      const err = new Error('Unprocessable Entity');
      err.response = {
        status: 422,
        data: {
          code: 'AI_INPUT_INVALID',
          message: 'SQL validation failure or raw schema text',
          details: [{ field: 'body', reason: 'LENGTH_OUT_OF_RANGE' }],
        },
      };
      throw err;
    },
  });

  const client = createAiChatApi(fakeClient);

  await assert.rejects(
    async () => client.sendMessage('conv-1', { clientMessageId: 'id-1', body: 'too long' }),
    (err) => {
      assert.equal(err.code, 'AI_INPUT_INVALID');
      assert.equal(err.httpStatus, 422);
      assert.doesNotMatch(err.message, /SQL validation failure/);
      assert.equal(err.keepDraft, true);
      assert.equal(err.details.length, 1);
      return true;
    }
  );
});

test('404 response maps to RESOURCE_NOT_FOUND', async () => {
  const fakeClient = createFakeHttpClient({
    getHandler: async () => {
      const err = new Error('Not Found');
      err.response = { status: 404, data: { message: 'Conversation conv-999 not found' } };
      throw err;
    },
  });

  const client = createAiChatApi(fakeClient);

  await assert.rejects(
    async () => client.getConversation('conv-999'),
    (err) => {
      assert.equal(err.code, 'RESOURCE_NOT_FOUND');
      assert.equal(err.httpStatus, 404);
      return true;
    }
  );
});

test('when aiEnabled is false, mutation methods throw AI_DISABLED fail-closed without network calls', async () => {
  const fakeClient = createFakeHttpClient();
  const client = createAiChatApi(fakeClient, { aiEnabled: false });

  await assert.rejects(
    async () => client.createConversation(),
    (err) => {
      assert.equal(err.code, 'AI_DISABLED');
      assert.equal(err.httpStatus, 503);
      return true;
    }
  );

  await assert.rejects(
    async () => client.sendMessage('conv-1', { clientMessageId: 'id-1', body: 'hi' }),
    (err) => {
      assert.equal(err.code, 'AI_DISABLED');
      return true;
    }
  );

  await assert.rejects(
    async () => client.retryRun('conv-1', 'run-1', 1, 'key-1'),
    (err) => {
      assert.equal(err.code, 'AI_DISABLED');
      return true;
    }
  );

  await assert.rejects(
    async () => client.cancelRun('conv-1', 'run-1', 1, 'key-1'),
    (err) => {
      assert.equal(err.code, 'AI_DISABLED');
      return true;
    }
  );

  await assert.rejects(
    async () => client.archiveConversation('conv-1', 1, 'key-1'),
    (err) => {
      assert.equal(err.code, 'AI_DISABLED');
      return true;
    }
  );

  assert.equal(fakeClient.calls.length, 0, 'No HTTP request must be made when aiEnabled is false');
});

test('mapAiMessage keeps seq as a string for both string and number inputs', () => {
  const msgFromNumber = mapAiMessage({
    id: 'msg-1',
    seq: 42,
    sender_id: 'user-1',
    sender_role: 'ATTENDEE',
    body: 'Hello',
  });
  assert.strictEqual(msgFromNumber.seq, '42');

  const msgFromString = mapAiMessage({
    id: 'msg-2',
    seq: '999999999999999999',
    sender_id: 'user-1',
    sender_role: 'ATTENDEE',
    body: 'Large seq',
  });
  assert.strictEqual(msgFromString.seq, '999999999999999999');

  const msgNullSeq = mapAiMessage({
    id: 'msg-3',
    seq: null,
    body: 'No seq',
  });
  assert.strictEqual(msgNullSeq.seq, null);
});

test('mapAiMessage recognises AI_ASSISTANT sender_role as assistant', () => {
  const assistantMsg = mapAiMessage(
    {
      id: 'msg-ai',
      seq: '10',
      sender_id: 'ai-assistant',
      sender_role: 'AI_ASSISTANT',
      body: 'AI response',
      payload: { turnId: 'turn-1' },
    },
    'user-current'
  );

  assert.equal(assistantMsg.sender, 'assistant');
  assert.equal(assistantMsg.isAssistant, true);
  assert.equal(assistantMsg.senderRole, 'AI_ASSISTANT');
  assert.equal(assistantMsg.body, 'AI response');

  const userMsg = mapAiMessage(
    {
      id: 'msg-me',
      seq: '9',
      sender_id: 'user-current',
      sender_role: 'ATTENDEE',
      body: 'User question',
    },
    'user-current'
  );
  assert.equal(userMsg.sender, 'me');
  assert.equal(userMsg.isAssistant, false);

  const partnerMsg = mapAiMessage(
    {
      id: 'msg-other',
      seq: '8',
      sender_id: 'user-other',
      sender_role: 'ATTENDEE',
      body: 'Other question',
    },
    'user-current'
  );
  assert.equal(partnerMsg.sender, 'partner');
  assert.equal(partnerMsg.isAssistant, false);
});

test('mapAiMessage maps REDACTED to body/payload null and retains contentStatus using history-redacted fixture', () => {
  const redactedFixture = loadFixture('history-redacted.example.json');
  const mapped = mapAiMessage(redactedFixture, 'user-1');

  assert.equal(mapped.id, '7c2c59d7-77b6-47f8-b537-8930bbd4ba27');
  assert.strictEqual(mapped.seq, '12');
  assert.equal(mapped.sender, 'assistant');
  assert.equal(mapped.isAssistant, true);
  assert.equal(mapped.contentStatus, 'REDACTED');
  assert.strictEqual(mapped.body, null);
  assert.strictEqual(mapped.text, null);
  assert.strictEqual(mapped.payload, null);
});

test('mapAiMessage nullifies body and payload when contentStatus is REDACTED even if raw had text', () => {
  const rawWithStaleText = {
    id: 'msg-revoked',
    seq: 15,
    sender_role: 'AI_ASSISTANT',
    body: 'Leaked excerpt that should have been redacted',
    payload: { citations: ['doc-1'] },
    contentStatus: 'REDACTED',
  };

  const mapped = mapAiMessage(rawWithStaleText, 'user-1');
  assert.strictEqual(mapped.body, null);
  assert.strictEqual(mapped.text, null);
  assert.strictEqual(mapped.payload, null);
  assert.equal(mapped.contentStatus, 'REDACTED');
  assert.strictEqual(mapped.seq, '15');
});

test('mapAiMessage carries payload, contentStatus and aiTurn', () => {
  const raw = {
    id: 'msg-full',
    seq: '20',
    sender_role: 'ATTENDEE',
    body: 'Question with turn projection',
    payload: { custom: 'data' },
    contentStatus: 'AVAILABLE',
    aiTurn: {
      id: 'turn-123',
      currentRun: {
        id: 'run-456',
        status: 'FAILED',
        errorCode: 'AI_TIMEOUT',
        retryable: true,
      },
      acceptedMessageId: null,
    },
  };

  const mapped = mapAiMessage(raw, 'user-1');
  assert.deepEqual(mapped.payload, { custom: 'data' });
  assert.equal(mapped.contentStatus, 'AVAILABLE');
  assert.equal(mapped.aiTurn?.id, 'turn-123');
  assert.equal(mapped.aiTurn?.currentRun?.errorCode, 'AI_TIMEOUT');
});

test('Idempotency-Key: the format the live Gateway rejected fails, every generated key passes the server rule', async () => {
  const { idempotencyKeyTooLong } = loadFixture('live-gateway.json');
  const { isValidIdempotencyKey, newIdempotencyKey } = await import('./aiChatApi.js');
  assert.equal(idempotencyKeyTooLong.status, 422);
  assert.equal(idempotencyKeyTooLong.body.message, 'Invalid Idempotency-Key');
  assert.equal(isValidIdempotencyKey(idempotencyKeyTooLong.request.headers['Idempotency-Key']), false);

  const serverRule = /^[A-Za-z0-9._:-]{1,64}$/; // chat-service src/ai/idempotency.js
  const seen = new Set();
  for (const prefix of ['conv', 'retry', 'cancel', 'archive', '', 'a very long / unsafe prefix value']) {
    const key = newIdempotencyKey(prefix);
    assert.match(key, serverRule, key);
    assert.equal(isValidIdempotencyKey(key), true, key);
    seen.add(key);
  }
  assert.equal(seen.size, 6, 'keys are unique');
  for (const bad of [null, undefined, '', 'x'.repeat(65), 'has space', 'ümlaut']) {
    assert.equal(isValidIdempotencyKey(bad), false, String(bad));
  }
});

test('mapAiMessage preserves validated payload.cards on assistant messages and redaction clears them', () => {
  const cardsFixture = loadFixture('ai-answer-cards.example.json');
  const rawAssistant = {
    id: 'msg-cards-1',
    conversation_id: 'conv-1',
    seq: '21',
    sender_role: 'AI_ASSISTANT',
    body: 'Đây là thông tin vé và sự kiện của bạn.',
    contentStatus: 'AVAILABLE',
    payload: {
      ...cardsFixture,
      cards: [
        ...cardsFixture.cards,
        {
          type: 'ORDER',
          resourceId: 'bad-order',
          title: 'Invalid Route',
          status: 'CONFIRMED',
          asOf: '2026-11-25T10:00:00Z',
          routeKey: 'UNKNOWN_ROUTE',
          routeParams: { registrationId: 'reg-bad' },
        },
      ],
    },
  };

  const mapped = mapAiMessage(rawAssistant, 'user-1');
  assert.equal(mapped.isAssistant, true);
  assert.equal(mapped.payload.cards.length, 2);
  assert.equal(mapped.payload.cards[0].routeKey, 'MY_TICKETS');
  assert.equal(mapped.payload.cards[1].routeKey, 'EVENT_DETAILS');

  // Redacted message clears body and payload (including cards)
  const redacted = mapAiMessage({ ...rawAssistant, contentStatus: 'REDACTED' }, 'user-1');
  assert.equal(redacted.contentStatus, 'REDACTED');
  assert.strictEqual(redacted.payload, null);

  // Socket message:redacted clears payload.cards in conversation store
  const initialState = createInitialConversationState();
  const opened = aiConversationReducer(initialState, {
    type: AI_STORE_ACTIONS.OPEN_SUCCESS,
    payload: {
      conversation: { id: 'conv-1', type: 'AI_CHAT' },
      messages: [mapped],
      activeAiRun: null,
      hasMore: false,
    },
  });
  assert.equal(opened.messages[0].payload.cards.length, 2);

  const afterSocketRedact = aiConversationReducer(opened, {
    type: AI_STORE_ACTIONS.REDACT_MESSAGE,
    payload: { conversationId: 'conv-1', messageId: 'msg-cards-1' },
  });
  assert.equal(afterSocketRedact.messages[0].contentStatus, 'REDACTED');
  assert.strictEqual(afterSocketRedact.messages[0].payload, null);
});
