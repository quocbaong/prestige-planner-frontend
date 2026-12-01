import test from 'node:test';
import assert from 'node:assert/strict';

import {
  canRetryCopilot,
  getOrCreateActionKey,
  isTerminalPollError,
  prepareCreateAttempt,
  resolveActionFailure,
  resolveCreateFailure,
  resolveTerminalPollGeneration,
} from './copilotRequestState.js';

test('pending create request keeps exact {key, body, revision, snapshot} on timeout/5xx and enables Retry regardless of mapped.action', () => {
  let seq = 0;
  const createKey = (prefix) => `${prefix}-${++seq}`;

  const firstAttempt = prepareCreateAttempt({
    pendingCreate: null,
    nextRequest: {
      body: { type: 'EVENT_DRAFT', brief: 'Brief ban đầu', formRevision: 10 },
      revision: 10,
      snapshot: { title: 'Ban đầu' },
    },
    createKey,
  });

  assert.equal(firstAttempt.reusedPending, false);
  assert.equal(firstAttempt.request.key, 'gen-1');

  // Axios timeout / network error yields UNKNOWN_ERROR with httpStatus: null, action: 'none'
  const timeoutError = { code: 'UNKNOWN_ERROR', httpStatus: null, action: 'none' };
  const afterTimeout = resolveCreateFailure(firstAttempt.request, timeoutError);
  assert.equal(afterTimeout, firstAttempt.request);
  assert.equal(
    canRetryCopilot({
      isGenerating: false,
      serverAccepted: false,
      generation: null,
      hasPendingCreate: Boolean(afterTimeout),
      errorInfo: timeoutError,
    }),
    true
  );

  // 502 / 504 gateway error with action: 'none' also keeps pendingCreate and shows Retry
  const badGatewayError = { code: 'UNKNOWN_ERROR', httpStatus: 502, action: 'none' };
  const after502 = resolveCreateFailure(afterTimeout, badGatewayError);
  assert.equal(after502, firstAttempt.request);
  assert.equal(
    canRetryCopilot({
      isGenerating: false,
      serverAccepted: true, // even if an older SUCCEEDED generation was still displayed
      generation: { id: 'old-gen', status: 'SUCCEEDED', retryable: false },
      hasPendingCreate: Boolean(after502),
      errorInfo: badGatewayError,
    }),
    true
  );

  // Even if user edited brief/form after timeout, preparing another attempt reuses exact stored body + key
  const retryAttempt = prepareCreateAttempt({
    pendingCreate: after502,
    nextRequest: {
      body: { type: 'EVENT_DRAFT', brief: 'Brief đã sửa sau timeout', formRevision: 99 },
      revision: 99,
      snapshot: { title: 'Đã sửa' },
    },
    createKey,
  });
  assert.equal(retryAttempt.reusedPending, true);
  assert.equal(retryAttempt.request.key, 'gen-1');
  assert.deepEqual(retryAttempt.request.body, {
    type: 'EVENT_DRAFT',
    brief: 'Brief ban đầu',
    formRevision: 10,
  });
  assert.equal(retryAttempt.request.revision, 10);

  // Deterministic 4xx clears pendingCreate
  const validationError = { code: 'AI_INPUT_INVALID', httpStatus: 422, action: 'none' };
  const after422 = resolveCreateFailure(retryAttempt.request, validationError);
  assert.equal(after422, null);
});

test('retry and cancel reuse one idempotency key per (generationId, version) until definitive response', () => {
  let seq = 0;
  const createKey = (prefix) => `${prefix}-${++seq}`;

  // Retry key for gen-1 v2
  const r1 = getOrCreateActionKey(null, 'gen-1', 2, 'retry', createKey);
  assert.equal(r1.reused, false);
  assert.equal(r1.entry.key, 'retry-1');

  // Timeout keeps the key
  const afterTimeout = resolveActionFailure(r1.entry, { httpStatus: null, action: 'none' });
  assert.equal(afterTimeout, r1.entry);

  // Next retry click for same (gen-1, 2) reuses 'retry-1'
  const r2 = getOrCreateActionKey(afterTimeout, 'gen-1', 2, 'retry', createKey);
  assert.equal(r2.reused, true);
  assert.equal(r2.entry.key, 'retry-1');

  // Deterministic 4xx (e.g. 409 VERSION_CONFLICT) clears it
  const after409 = resolveActionFailure(r2.entry, { httpStatus: 409, action: 'refresh' });
  assert.equal(after409, null);

  // New version gets a new key
  const r3 = getOrCreateActionKey(after409, 'gen-1', 3, 'retry', createKey);
  assert.equal(r3.reused, false);
  assert.equal(r3.entry.key, 'retry-2');

  // Cancel key behaves identically
  const c1 = getOrCreateActionKey(null, 'gen-1', 3, 'cancel', createKey);
  assert.equal(c1.reused, false);
  assert.equal(c1.entry.key, 'cancel-3');

  const after504 = resolveActionFailure(c1.entry, { httpStatus: 504, action: 'none' });
  const c2 = getOrCreateActionKey(after504, 'gen-1', 3, 'cancel', createKey);
  assert.equal(c2.reused, true);
  assert.equal(c2.entry.key, 'cancel-3');
});

test('Decision 32b: terminal poll errors (410, 404, 401, 403) stop polling and end active generation state', () => {
  const activeGen = { id: 'gen-poll', status: 'RUNNING', version: 1, retryable: true };

  // 410 AI_ARTIFACT_EXPIRED -> EXPIRED, retryable: false
  const err410 = { code: 'AI_ARTIFACT_EXPIRED', httpStatus: 410 };
  assert.equal(isTerminalPollError(err410), true);
  const expiredGen = resolveTerminalPollGeneration(activeGen, err410);
  assert.equal(expiredGen.status, 'EXPIRED');
  assert.equal(expiredGen.retryable, false);
  assert.equal(expiredGen.errorCode, 'AI_ARTIFACT_EXPIRED');
  assert.equal(
    canRetryCopilot({
      isGenerating: false,
      serverAccepted: true,
      generation: expiredGen,
      hasPendingCreate: false,
      errorInfo: err410,
    }),
    false
  );

  // 404 RESOURCE_NOT_FOUND -> FAILED, retryable: false (never poll 404 forever)
  const err404 = { code: 'RESOURCE_NOT_FOUND', httpStatus: 404 };
  assert.equal(isTerminalPollError(err404), true);
  const notFoundGen = resolveTerminalPollGeneration(activeGen, err404);
  assert.equal(notFoundGen.status, 'FAILED');
  assert.equal(notFoundGen.retryable, false);
  assert.equal(notFoundGen.errorCode, 'RESOURCE_NOT_FOUND');

  // 401 AUTHENTICATION_REQUIRED and 403 AI_FEATURE_FORBIDDEN -> terminal
  assert.equal(isTerminalPollError({ code: 'AUTHENTICATION_REQUIRED', httpStatus: 401 }), true);
  assert.equal(isTerminalPollError({ code: 'AI_FEATURE_FORBIDDEN', httpStatus: 403 }), true);

  // Transient 502/503 or timeout -> NOT terminal, keep polling
  assert.equal(isTerminalPollError({ code: 'UNKNOWN_ERROR', httpStatus: 502 }), false);
  assert.equal(isTerminalPollError({ code: 'AI_TIMEOUT', httpStatus: null }), false);
});
