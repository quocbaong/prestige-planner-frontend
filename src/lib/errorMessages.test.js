import test from 'node:test';
import assert from 'node:assert/strict';
import { apiErrorMessage, normalizeApiError } from './errorMessages.js';

// Bug 12: a slow ticket or payment service used to reach the attendee as "Internal server error".
// order-service now answers 503 ORDER_DEPENDENCY_UNAVAILABLE; the attendee must be told to retry,
// whatever wording the server put in the message.
test('a busy dependency during booking tells the attendee to retry', () => {
  const error = {
    apiError: { status: 503, code: 'ORDER_DEPENDENCY_UNAVAILABLE', message: 'Ticket quote unavailable' },
  };

  assert.equal(apiErrorMessage(error, 'Có lỗi xảy ra khi đăng ký vé.'), 'Hệ thống đang bận, vui lòng thử lại.');
});

test('an unmapped code still falls back to the server message', () => {
  const error = { apiError: { status: 409, code: 'ORDER_CONFLICT', message: 'Only pending registrations can be cancelled' } };

  assert.equal(apiErrorMessage(error, 'fallback'), 'Only pending registrations can be cancelled');
});

test('normalizeApiError preserves extra top-level fields when details is an empty array', () => {
  const error = {
    response: {
      status: 409,
      data: {
        code: 'TRANSFER_LOCKED',
        message: 'Ticket transfer is locked',
        correlationId: 'body-corr',
        details: [],
        lockedFrom: '2026-11-25T09:00:00Z',
      },
    },
  };

  const normalized = normalizeApiError(error, 'header-corr');

  assert.deepEqual(normalized, {
    status: 409,
    code: 'TRANSFER_LOCKED',
    message: 'Ticket transfer is locked',
    correlationId: 'header-corr',
    details: [],
    error: 'Ticket transfer is locked',
    lockedFrom: '2026-11-25T09:00:00Z',
  });
});

test('normalizeApiError keeps body code and message while HTTP status always wins', () => {
  const error = {
    response: {
      status: 409,
      data: {
        status: 200,
        code: 'TICKET_ALREADY_CHECKED_IN',
        message: 'Ticket already checked in',
        error: 'Raw error text',
        details: [],
        checkedInAt: '2026-11-25T09:41:12Z',
      },
    },
  };

  const normalized = normalizeApiError(error);

  assert.equal(normalized.status, 409);
  assert.equal(normalized.code, 'TICKET_ALREADY_CHECKED_IN');
  assert.equal(normalized.message, 'Ticket already checked in');
  assert.equal(normalized.error, 'Ticket already checked in');
  assert.equal(normalized.checkedInAt, '2026-11-25T09:41:12Z');
  assert.deepEqual(normalized.details, []);
});

test('normalizeApiError keeps existing behavior for non-object bodies (string, null, undefined)', () => {
  assert.deepEqual(
    normalizeApiError({
      code: 'ERR_BAD_RESPONSE',
      message: 'Request failed with status code 502',
      response: { status: 502, data: 'Bad Gateway' },
    }),
    {
      status: 502,
      code: 'ERR_BAD_RESPONSE',
      message: 'Request failed with status code 502',
      correlationId: null,
      details: 'Bad Gateway',
      error: 'Request failed with status code 502',
    }
  );

  assert.deepEqual(
    normalizeApiError({
      message: 'Internal error',
      response: { status: 500, data: null },
    }),
    {
      status: 500,
      code: 'REQUEST_FAILED',
      message: 'Internal error',
      correlationId: null,
      details: null,
      error: 'Internal error',
    }
  );

  assert.deepEqual(
    normalizeApiError({
      code: 'ERR_NETWORK',
      message: 'Network Error',
    }),
    {
      status: 0,
      code: 'ERR_NETWORK',
      message: 'Network Error',
      correlationId: null,
      details: undefined,
      error: 'Network Error',
    }
  );
});
