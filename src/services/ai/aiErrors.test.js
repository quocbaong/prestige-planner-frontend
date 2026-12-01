import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import {
  AI_ERROR_CODES,
  AI_ERROR_ACTIONS,
  AI_ERROR_UX_STATES,
  AI_ERROR_CATALOGUE,
  AI_QUOTA_REASONS,
  HTTP_STATUS_TO_AI_ERROR_CODE,
  isAiErrorCode,
  parseRetryAfter,
  formatResetAtLocal,
  mapAiError,
  getAiErrorInfo,
} from './aiErrors.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

function loadFixture(filename) {
  const filePath = join(__dirname, '__fixtures__', filename);
  const raw = readFileSync(filePath, 'utf-8');
  return JSON.parse(raw.replace(/^\uFEFF/, ''));
}

test('every API §9 error/async code is defined and mapped with autoRetry=false', () => {
  const expectedCodes = [
    'AUTHENTICATION_REQUIRED',
    'AI_FEATURE_FORBIDDEN',
    'RESOURCE_NOT_FOUND',
    'IDEMPOTENCY_CONFLICT',
    'AI_TURN_IN_PROGRESS',
    'VERSION_CONFLICT',
    'AI_RESULT_ALREADY_COMMITTED',
    'CONVERSATION_ARCHIVED',
    'AI_INPUT_INVALID',
    'AI_QUOTA_EXCEEDED',
    'AI_CONCURRENCY_LIMIT',
    'AI_DISABLED',
    'AI_QUEUE_FULL',
    'AI_ARTIFACT_EXPIRED',
    'AI_TIMEOUT',
    'AI_PROVIDER_UNAVAILABLE',
    'AI_OUTPUT_INVALID',
    'AI_CONTEXT_REVOKED',
    'AI_BUDGET_UNAVAILABLE',
    'AI_CANCELLED',
  ];

  const validActions = new Set(Object.values(AI_ERROR_ACTIONS));

  for (const code of expectedCodes) {
    assert.equal(isAiErrorCode(code), true, `Code ${code} must be a known AI error code`);
    const mapping = mapAiError(code);

    assert.equal(mapping.code, code, `Mapped code must equal ${code}`);
    assert.equal(mapping.autoRetry, false, `autoRetry must be false for ${code}`);
    assert.ok(typeof mapping.uxState === 'string' && mapping.uxState.length > 0, `uxState must be non-empty string for ${code}`);
    assert.ok(typeof mapping.userMessageKey === 'string' && mapping.userMessageKey.length > 0, `userMessageKey must be non-empty string for ${code}`);
    assert.ok(typeof mapping.userMessage === 'string' && mapping.userMessage.length > 0, `userMessage must be non-empty string for ${code}`);
    assert.equal(mapping.message, mapping.userMessage, `message alias must match userMessage for ${code}`);
    assert.ok(validActions.has(mapping.action), `action '${mapping.action}' must be one of allowed actions for ${code}`);
  }
});

test('PROVE: synchronous request rejections keep user draft (keepDraft=true)', () => {
  const syncDraftKeepingCodes = [
    { code: 'AUTHENTICATION_REQUIRED', action: AI_ERROR_ACTIONS.REFRESH },
    { code: 'AI_FEATURE_FORBIDDEN', action: AI_ERROR_ACTIONS.DISABLE },
    { code: 'IDEMPOTENCY_CONFLICT', action: AI_ERROR_ACTIONS.NONE },
    { code: 'AI_TURN_IN_PROGRESS', action: AI_ERROR_ACTIONS.REFRESH },
    { code: 'AI_INPUT_INVALID', action: AI_ERROR_ACTIONS.NONE },
    { code: 'AI_QUOTA_EXCEEDED', action: AI_ERROR_ACTIONS.RETRY },
    { code: 'AI_CONCURRENCY_LIMIT', action: AI_ERROR_ACTIONS.RETRY },
    { code: 'AI_DISABLED', action: AI_ERROR_ACTIONS.DISABLE },
    { code: 'AI_QUEUE_FULL', action: AI_ERROR_ACTIONS.RETRY },
    { code: 'UNKNOWN_ERROR', action: AI_ERROR_ACTIONS.NONE },
  ];

  for (const { code, action } of syncDraftKeepingCodes) {
    const mapped = mapAiError(code);
    assert.equal(mapped.code, code);
    assert.equal(mapped.keepDraft, true, `${code} must keep user draft (keepDraft=true)`);
    assert.equal(mapped.action, action, `${code} must map to action ${action}`);
    assert.equal(mapped.autoRetry, false);
  }
});

test('PROVE: committed async run errors and state changes do not keep user draft (keepDraft=false)', () => {
  const nonDraftCodes = [
    'RESOURCE_NOT_FOUND',
    'VERSION_CONFLICT',
    'AI_RESULT_ALREADY_COMMITTED',
    'CONVERSATION_ARCHIVED',
    'AI_ARTIFACT_EXPIRED',
    'AI_TIMEOUT',
    'AI_PROVIDER_UNAVAILABLE',
    'AI_OUTPUT_INVALID',
    'AI_CONTEXT_REVOKED',
    'AI_BUDGET_UNAVAILABLE',
    'AI_CANCELLED',
  ];

  for (const code of nonDraftCodes) {
    const mapped = mapAiError(code);
    assert.equal(mapped.code, code);
    assert.equal(mapped.keepDraft, false, `Code ${code} must have keepDraft=false`);
    assert.equal(mapped.autoRetry, false);
  }
});

test('handles real Axios-shaped errors carrying ERR_BAD_REQUEST and ERR_BAD_RESPONSE', () => {
  // 1. Axios 409 AI_TURN_IN_PROGRESS with Axios code 'ERR_BAD_REQUEST'
  const axiosTurnInProgress = {
    code: 'ERR_BAD_REQUEST',
    response: {
      status: 409,
      data: {
        code: 'AI_TURN_IN_PROGRESS',
        message: 'Trợ lý AI đang xử lý câu trả lời trước đó.',
        correlationId: 'corr-turn-progress',
      },
      headers: {
        'retry-after': '5',
      },
    },
  };
  const mappedTurn = mapAiError(axiosTurnInProgress);
  assert.equal(mappedTurn.code, 'AI_TURN_IN_PROGRESS');
  assert.equal(mappedTurn.httpStatus, 409);
  assert.equal(mappedTurn.uxState, AI_ERROR_UX_STATES.TURN_IN_PROGRESS);
  assert.equal(mappedTurn.action, AI_ERROR_ACTIONS.REFRESH);
  assert.equal(mappedTurn.keepDraft, true);
  assert.equal(mappedTurn.autoRetry, false);
  assert.equal(mappedTurn.retryAfter, 5);

  // 2. Axios 409 CONVERSATION_ARCHIVED with Axios code 'ERR_BAD_REQUEST'
  const axiosArchived = {
    code: 'ERR_BAD_REQUEST',
    response: {
      status: 409,
      data: {
        code: 'CONVERSATION_ARCHIVED',
        message: 'Cuộc hội thoại đã lưu trữ.',
        correlationId: 'corr-archived',
      },
    },
  };
  const mappedArchived = mapAiError(axiosArchived);
  assert.equal(mappedArchived.code, 'CONVERSATION_ARCHIVED');
  assert.equal(mappedArchived.httpStatus, 409);
  assert.equal(mappedArchived.uxState, AI_ERROR_UX_STATES.ARCHIVED);
  assert.equal(mappedArchived.action, AI_ERROR_ACTIONS.NEW_CONVERSATION);
  assert.equal(mappedArchived.keepDraft, false);
  assert.equal(mappedArchived.autoRetry, false);

  // 3. Axios 429 AI_CONCURRENCY_LIMIT with Axios code 'ERR_BAD_REQUEST' and Retry-After
  const axiosConcurrency = {
    code: 'ERR_BAD_REQUEST',
    response: {
      status: 429,
      data: {
        code: 'AI_CONCURRENCY_LIMIT',
        message: 'Quá tải đồng thời.',
        correlationId: 'corr-concurrency',
      },
      headers: {
        'Retry-After': '15',
      },
    },
  };
  const mappedConcurrency = mapAiError(axiosConcurrency);
  assert.equal(mappedConcurrency.code, 'AI_CONCURRENCY_LIMIT');
  assert.equal(mappedConcurrency.httpStatus, 429);
  assert.equal(mappedConcurrency.uxState, AI_ERROR_UX_STATES.QUOTA);
  assert.equal(mappedConcurrency.action, AI_ERROR_ACTIONS.RETRY);
  assert.equal(mappedConcurrency.keepDraft, true);
  assert.equal(mappedConcurrency.retryAfter, 15);
  assert.equal(mappedConcurrency.autoRetry, false);

  // 4. Axios 503 AI_QUEUE_FULL with Axios code 'ERR_BAD_RESPONSE' and Retry-After
  const axiosQueueFull = {
    code: 'ERR_BAD_RESPONSE',
    response: {
      status: 503,
      data: {
        code: 'AI_QUEUE_FULL',
        message: 'Hàng đợi đầy.',
        correlationId: 'corr-queue-full',
      },
      headers: {
        'retry-after': '30',
      },
    },
  };
  const mappedQueueFull = mapAiError(axiosQueueFull);
  assert.equal(mappedQueueFull.code, 'AI_QUEUE_FULL');
  assert.equal(mappedQueueFull.httpStatus, 503);
  assert.equal(mappedQueueFull.uxState, AI_ERROR_UX_STATES.QUEUE_FULL);
  assert.equal(mappedQueueFull.action, AI_ERROR_ACTIONS.RETRY);
  assert.equal(mappedQueueFull.keepDraft, true);
  assert.equal(mappedQueueFull.retryAfter, 30);
  assert.equal(mappedQueueFull.autoRetry, false);

  // 5. Axios 503 AI_DISABLED with Axios code 'ERR_BAD_RESPONSE'
  const axiosDisabled = {
    code: 'ERR_BAD_RESPONSE',
    response: {
      status: 503,
      data: {
        code: 'AI_DISABLED',
        message: 'Tính năng tạm tắt.',
      },
    },
  };
  const mappedDisabled = mapAiError(axiosDisabled);
  assert.equal(mappedDisabled.code, 'AI_DISABLED');
  assert.equal(mappedDisabled.httpStatus, 503);
  assert.equal(mappedDisabled.uxState, AI_ERROR_UX_STATES.DISABLED);
  assert.equal(mappedDisabled.action, AI_ERROR_ACTIONS.DISABLE);
  assert.equal(mappedDisabled.keepDraft, true);
  assert.equal(mappedDisabled.autoRetry, false);
});

test('handles errors shaped like axios.js normalizeError output with apiError property', () => {
  const normalizedError = {
    code: 'ERR_BAD_REQUEST',
    apiError: {
      status: 409,
      code: 'AI_TURN_IN_PROGRESS',
      message: 'Trợ lý AI đang xử lý câu trả lời trước đó. Bản nháp của bạn đã được giữ lại.',
      correlationId: 'ai-norm-01',
      details: [],
    },
    response: {
      status: 409,
      data: {
        status: 409,
        code: 'AI_TURN_IN_PROGRESS',
        message: 'Trợ lý AI đang xử lý câu trả lời trước đó. Bản nháp của bạn đã được giữ lại.',
        correlationId: 'ai-norm-01',
        details: [],
      },
      headers: {
        'retry-after': '12',
      },
    },
  };

  const mapped = mapAiError(normalizedError);
  assert.equal(mapped.code, 'AI_TURN_IN_PROGRESS');
  assert.equal(mapped.httpStatus, 409);
  assert.equal(mapped.action, AI_ERROR_ACTIONS.REFRESH);
  assert.equal(mapped.keepDraft, true);
  assert.equal(mapped.retryAfter, 12);
  assert.equal(mapped.autoRetry, false);
});

test('handles ai-input-invalid fixture from FE-01 accurately', () => {
  const invalidFixture = loadFixture('ai-input-invalid.example.json');
  assert.equal(invalidFixture.code, 'AI_INPUT_INVALID');

  const mapped = mapAiError(invalidFixture);
  assert.equal(mapped.code, 'AI_INPUT_INVALID');
  assert.equal(mapped.uxState, AI_ERROR_UX_STATES.INPUT_INVALID);
  assert.equal(mapped.userMessageKey, 'ai.error.input_invalid');
  assert.ok(mapped.userMessage.includes('không hợp lệ'));
  assert.equal(mapped.keepDraft, true);
  assert.equal(mapped.autoRetry, false);
  assert.equal(mapped.action, AI_ERROR_ACTIONS.NONE);
  assert.deepEqual(mapped.details, [{ field: 'body', reason: 'LENGTH_OUT_OF_RANGE' }]);
});

test('handles 429 quota exceeded example from API §14 with Retry-After header', () => {
  const quotaFixture = {
    code: 'AI_QUOTA_EXCEEDED',
    message: 'Bạn đã đạt giới hạn sử dụng AI trong kỳ hiện tại.',
    correlationId: 'ai-example-03',
    details: [{ field: 'quota', reason: 'DAILY_RUN_LIMIT' }],
  };

  // HTTP response wrapping with Retry-After header
  const errorResponse = {
    response: {
      status: 429,
      data: quotaFixture,
      headers: {
        'retry-after': '60',
      },
    },
  };

  const mapped = mapAiError(errorResponse);
  assert.equal(mapped.code, 'AI_QUOTA_EXCEEDED');
  assert.equal(mapped.httpStatus, 429);
  assert.equal(mapped.uxState, AI_ERROR_UX_STATES.QUOTA);
  assert.equal(mapped.userMessageKey, 'ai.error.quota_exceeded');
  assert.ok(mapped.userMessage.includes('giới hạn'));
  assert.equal(mapped.keepDraft, true);
  assert.equal(mapped.autoRetry, false);
  assert.equal(mapped.action, AI_ERROR_ACTIONS.RETRY);
  assert.equal(mapped.retryAfter, 60);
  assert.deepEqual(mapped.details, [{ field: 'quota', reason: 'DAILY_RUN_LIMIT' }]);
});

test('handles 429 AI_CONCURRENCY_LIMIT with Retry-After', () => {
  const error = {
    code: 'AI_CONCURRENCY_LIMIT',
    headers: {
      'Retry-After': '15',
    },
  };

  const mapped = mapAiError(error);
  assert.equal(mapped.code, 'AI_CONCURRENCY_LIMIT');
  assert.equal(mapped.uxState, AI_ERROR_UX_STATES.QUOTA);
  assert.equal(mapped.action, AI_ERROR_ACTIONS.RETRY);
  assert.equal(mapped.keepDraft, true);
  assert.equal(mapped.retryAfter, 15);
  assert.equal(mapped.autoRetry, false);
});

test('parses Retry-After in numeric, string, HTTP-date, and missing formats', () => {
  assert.equal(parseRetryAfter(null), null);
  assert.equal(parseRetryAfter(undefined), null);
  assert.equal(parseRetryAfter(''), null);
  assert.equal(parseRetryAfter('   '), null);
  assert.equal(parseRetryAfter('invalid-string'), null);
  assert.equal(parseRetryAfter(-10), null);
  assert.equal(parseRetryAfter(30), 30);
  assert.equal(parseRetryAfter('45'), 45);

  // Object with headers
  assert.equal(parseRetryAfter({ headers: { 'retry-after': '120' } }), 120);
  assert.equal(parseRetryAfter({ response: { headers: { 'Retry-After': '90' } } }), 90);
  assert.equal(parseRetryAfter({ retryAfter: 25 }), 25);
  assert.equal(parseRetryAfter({ apiError: { retryAfter: 18 } }), 18);

  // Future HTTP-date
  const futureDate = new Date(Date.now() + 50000).toUTCString();
  const parsedSeconds = parseRetryAfter(futureDate);
  assert.ok(parsedSeconds >= 45 && parsedSeconds <= 55, `Parsed seconds ${parsedSeconds} should be around 50`);
});

test('HTTP status code fallback maps accurately when error code is omitted', () => {
  for (const [statusStr, expectedCode] of Object.entries(HTTP_STATUS_TO_AI_ERROR_CODE)) {
    const statusNum = parseInt(statusStr, 10);
    const mappedFromNum = mapAiError(statusNum);
    assert.equal(mappedFromNum.code, expectedCode);

    const mappedFromStr = mapAiError(statusStr);
    assert.equal(mappedFromStr.code, expectedCode);

    const mappedFromObj = mapAiError({ status: statusNum });
    assert.equal(mappedFromObj.code, expectedCode);

    // Axios error without server error code in data
    const mappedFromAxiosWithoutCode = mapAiError({
      code: statusNum >= 500 ? 'ERR_BAD_RESPONSE' : 'ERR_BAD_REQUEST',
      response: {
        status: statusNum,
        data: {},
      },
    });
    assert.equal(mappedFromAxiosWithoutCode.code, expectedCode);
  }
});

test('PROVE: unknown codes and server error envelopes fall back to safe generic message with NO raw server text', () => {
  const sensitiveRawErrors = [
    {
      code: 'DB_CONNECTION_FAILED',
      message: 'FATAL: password authentication failed for user "postgres" at host 10.0.0.5:5432',
      stack: 'Error: at Client.connect (/var/app/db.js:142:15)',
    },
    {
      code: 'INTERNAL_EXCEPTION',
      message: 'NullPointerException at com.prestige.planner.internal.SecretService.getKey(SecretService.java:88)',
    },
    'SOMETHING_UNEXPECTED',
    null,
    undefined,
    {},
    418,
  ];

  for (const err of sensitiveRawErrors) {
    const mapped = mapAiError(err);
    assert.equal(mapped.code, AI_ERROR_CODES.UNKNOWN_ERROR);
    assert.equal(mapped.uxState, AI_ERROR_UX_STATES.GENERIC_ERROR);
    assert.equal(mapped.userMessageKey, 'ai.error.generic');
    assert.equal(mapped.autoRetry, false);
    assert.equal(mapped.keepDraft, true);
    assert.equal(mapped.action, AI_ERROR_ACTIONS.NONE);

    // Verify absolutely no raw trace or sensitive message leaked into userMessage or message
    assert.equal(mapped.userMessage, 'Đã xảy ra lỗi khi xử lý yêu cầu AI. Vui lòng thử lại sau.');
    assert.equal(mapped.message, 'Đã xảy ra lỗi khi xử lý yêu cầu AI. Vui lòng thử lại sau.');
    assert.ok(!mapped.userMessage.includes('password'));
    assert.ok(!mapped.userMessage.includes('postgres'));
    assert.ok(!mapped.userMessage.includes('SecretService'));
    assert.ok(!mapped.userMessage.includes('FATAL'));
  }
});

test('verify specific actions per API §9 recovery rules', () => {
  // 401 AUTHENTICATION_REQUIRED -> refresh
  assert.equal(mapAiError('AUTHENTICATION_REQUIRED').action, AI_ERROR_ACTIONS.REFRESH);

  // 403 AI_FEATURE_FORBIDDEN -> disable
  assert.equal(mapAiError('AI_FEATURE_FORBIDDEN').action, AI_ERROR_ACTIONS.DISABLE);

  // 404 RESOURCE_NOT_FOUND -> none
  assert.equal(mapAiError('RESOURCE_NOT_FOUND').action, AI_ERROR_ACTIONS.NONE);

  // 409 VERSION_CONFLICT -> refresh
  assert.equal(mapAiError('VERSION_CONFLICT').action, AI_ERROR_ACTIONS.REFRESH);

  // 409 AI_RESULT_ALREADY_COMMITTED -> refresh
  assert.equal(mapAiError('AI_RESULT_ALREADY_COMMITTED').action, AI_ERROR_ACTIONS.REFRESH);

  // 409 CONVERSATION_ARCHIVED -> newConversation
  assert.equal(mapAiError('CONVERSATION_ARCHIVED').action, AI_ERROR_ACTIONS.NEW_CONVERSATION);

  // 503 AI_DISABLED -> disable
  assert.equal(mapAiError('AI_DISABLED').action, AI_ERROR_ACTIONS.DISABLE);

  // 503 AI_QUEUE_FULL -> retry
  assert.equal(mapAiError('AI_QUEUE_FULL').action, AI_ERROR_ACTIONS.RETRY);

  // 410 AI_ARTIFACT_EXPIRED -> retry
  assert.equal(mapAiError('AI_ARTIFACT_EXPIRED').action, AI_ERROR_ACTIONS.RETRY);

  // Async AI_TIMEOUT, AI_PROVIDER_UNAVAILABLE, AI_OUTPUT_INVALID -> retry
  assert.equal(mapAiError('AI_TIMEOUT').action, AI_ERROR_ACTIONS.RETRY);
  assert.equal(mapAiError('AI_PROVIDER_UNAVAILABLE').action, AI_ERROR_ACTIONS.RETRY);
  assert.equal(mapAiError('AI_OUTPUT_INVALID').action, AI_ERROR_ACTIONS.RETRY);

  // Async AI_CONTEXT_REVOKED, AI_BUDGET_UNAVAILABLE -> disable
  assert.equal(mapAiError('AI_CONTEXT_REVOKED').action, AI_ERROR_ACTIONS.DISABLE);
  assert.equal(mapAiError('AI_BUDGET_UNAVAILABLE').action, AI_ERROR_ACTIONS.DISABLE);

  // Async AI_CANCELLED -> none
  assert.equal(mapAiError('AI_CANCELLED').action, AI_ERROR_ACTIONS.NONE);
});

test('getAiErrorInfo is an alias to mapAiError', () => {
  assert.equal(getAiErrorInfo, mapAiError);
});

test('PROVE: no module imports axios, socket.io-client or network APIs', () => {
  const source = readFileSync(join(__dirname, 'aiErrors.js'), 'utf-8');
  assert.equal(/from\s+['"]axios['"]/.test(source), false, 'Must not import axios');
  assert.equal(/from\s+['"]socket\.io-client['"]/.test(source), false, 'Must not import socket.io-client');
  assert.equal(/from\s+['"]node:http['"]/.test(source), false, 'Must not import node:http');
  assert.equal(/from\s+['"]node:https['"]/.test(source), false, 'Must not import node:https');
  assert.equal(/fetch\(/.test(source), false, 'Must not use fetch');
});

test('AI_AUTHORIZATION_UNAVAILABLE (503 on send) keeps draft and AI_CONTEXT_REVOKED has no retry suggestion', () => {
  const authUnavail = mapAiError({
    response: {
      status: 503,
      data: {
        code: 'AI_AUTHORIZATION_UNAVAILABLE',
        message: 'Raw internal auth outage detail',
      },
    },
  });
  assert.equal(authUnavail.code, 'AI_AUTHORIZATION_UNAVAILABLE');
  assert.equal(authUnavail.httpStatus, 503);
  assert.equal(authUnavail.keepDraft, true);
  assert.equal(authUnavail.autoRetry, false);
  assert.doesNotMatch(authUnavail.userMessage, /Raw internal/);
  assert.ok(authUnavail.userMessage.length > 0);

  const revoked = mapAiError('AI_CONTEXT_REVOKED');
  assert.equal(revoked.code, 'AI_CONTEXT_REVOKED');
  assert.equal(revoked.action, AI_ERROR_ACTIONS.DISABLE);
  assert.equal(revoked.autoRetry, false);
  assert.doesNotMatch(revoked.userMessage, /thử lại/i);
});

test('maps copilot-artifact-expired fixture and HTTP 410 to AI_ARTIFACT_EXPIRED without raw server text', () => {
  const expiredFixture = loadFixture('copilot-artifact-expired.example.json');
  const mappedFromFixture = mapAiError({
    response: {
      status: 410,
      data: {
        ...expiredFixture,
        message: 'Raw internal purge detail must never leak',
      },
    },
  });

  assert.equal(mappedFromFixture.code, AI_ERROR_CODES.AI_ARTIFACT_EXPIRED);
  assert.equal(mappedFromFixture.httpStatus, 410);
  assert.equal(mappedFromFixture.uxState, AI_ERROR_UX_STATES.ARTIFACT_EXPIRED);
  assert.equal(mappedFromFixture.action, AI_ERROR_ACTIONS.RETRY);
  assert.equal(mappedFromFixture.keepDraft, false);
  assert.equal(mappedFromFixture.autoRetry, false);
  assert.doesNotMatch(mappedFromFixture.userMessage, /Raw internal purge detail/);

  const mappedFromStatus = mapAiError(410);
  assert.equal(mappedFromStatus.code, AI_ERROR_CODES.AI_ARTIFACT_EXPIRED);
  assert.equal(mappedFromStatus.httpStatus, 410);
});

test('maps BANNER_DAILY_LIMIT and IMAGE_SYSTEM_QUOTA fixtures with resetAt in local time and no raw server text', () => {
  const bannerQuotaFixture = loadFixture('copilot-banner-quota.example.json');
  const expectedBannerLocal = formatResetAtLocal('2026-11-30T00:00:00Z');
  assert.ok(expectedBannerLocal && expectedBannerLocal.length > 0);

  const mappedBanner = mapAiError({
    response: {
      status: 429,
      headers: { 'retry-after': '120' },
      data: {
        ...bannerQuotaFixture,
        message: 'Raw backend quota leak string',
      },
    },
  });

  assert.equal(mappedBanner.code, AI_ERROR_CODES.AI_QUOTA_EXCEEDED);
  assert.equal(mappedBanner.httpStatus, 429);
  assert.equal(mappedBanner.uxState, AI_ERROR_UX_STATES.QUOTA);
  assert.equal(mappedBanner.quotaReason, AI_QUOTA_REASONS.BANNER_DAILY_LIMIT);
  assert.equal(mappedBanner.resetAt, '2026-11-30T00:00:00Z');
  assert.equal(mappedBanner.resetAtLocal, expectedBannerLocal);
  assert.equal(mappedBanner.retryAfter, 120);
  assert.ok(mappedBanner.userMessage.includes(expectedBannerLocal));
  assert.doesNotMatch(mappedBanner.userMessage, /Raw backend quota leak/);

  const imageQuotaFixture = loadFixture('copilot-image-system-quota.example.json');
  const expectedSystemLocal = formatResetAtLocal('2026-11-30T00:00:00Z');
  const mappedSystem = mapAiError({
    response: {
      status: 429,
      headers: { 'retry-after': '300' },
      data: {
        ...imageQuotaFixture,
        message: 'Cloudflare neuron pool exhausted raw text',
      },
    },
  });

  assert.equal(mappedSystem.code, AI_ERROR_CODES.AI_QUOTA_EXCEEDED);
  assert.equal(mappedSystem.httpStatus, 429);
  assert.equal(mappedSystem.uxState, AI_ERROR_UX_STATES.QUOTA);
  assert.equal(mappedSystem.quotaReason, AI_QUOTA_REASONS.IMAGE_SYSTEM_QUOTA);
  assert.equal(mappedSystem.resetAt, '2026-11-30T00:00:00Z');
  assert.equal(mappedSystem.resetAtLocal, expectedSystemLocal);
  assert.equal(mappedSystem.retryAfter, 300);
  assert.ok(mappedSystem.userMessage.includes(expectedSystemLocal));
  assert.doesNotMatch(mappedSystem.userMessage, /Cloudflare neuron pool/);
});

test('ignores invalid resetAt values without leaking raw server strings', () => {
  const mapped = mapAiError({
    response: {
      status: 429,
      data: {
        code: 'AI_QUOTA_EXCEEDED',
        message: 'Raw text',
        details: [
          {
            field: 'quota',
            reason: 'BANNER_DAILY_LIMIT',
            resetAt: '<script>alert(1)</script>',
          },
        ],
      },
    },
  });

  assert.equal(mapped.code, AI_ERROR_CODES.AI_QUOTA_EXCEEDED);
  assert.equal(mapped.quotaReason, AI_QUOTA_REASONS.BANNER_DAILY_LIMIT);
  assert.equal(mapped.resetAt, null);
  assert.equal(mapped.resetAtLocal, null);
  assert.doesNotMatch(mapped.userMessage, /script/i);
  assert.doesNotMatch(mapped.userMessage, /Raw text/);
});

test('maps IDEMPOTENCY_CONFLICT and VERSION_CONFLICT safely without raw server text', () => {
  const idemp = mapAiError({
    response: {
      status: 409,
      data: {
        code: 'IDEMPOTENCY_CONFLICT',
        message: 'Internal hash mismatch on key X',
      },
    },
  });
  assert.equal(idemp.code, AI_ERROR_CODES.IDEMPOTENCY_CONFLICT);
  assert.equal(idemp.httpStatus, 409);
  assert.equal(idemp.uxState, AI_ERROR_UX_STATES.CONFLICT);
  assert.equal(idemp.keepDraft, true);
  assert.doesNotMatch(idemp.userMessage, /Internal hash mismatch/);

  const version = mapAiError({
    response: {
      status: 409,
      data: {
        code: 'VERSION_CONFLICT',
        message: 'Expected version 2 got 3',
      },
    },
  });
  assert.equal(version.code, AI_ERROR_CODES.VERSION_CONFLICT);
  assert.equal(version.httpStatus, 409);
  assert.equal(version.uxState, AI_ERROR_UX_STATES.CONFLICT);
  assert.equal(version.action, AI_ERROR_ACTIONS.REFRESH);
  assert.doesNotMatch(version.userMessage, /Expected version/);
});
