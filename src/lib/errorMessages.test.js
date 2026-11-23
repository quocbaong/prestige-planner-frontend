import test from 'node:test';
import assert from 'node:assert/strict';
import { apiErrorMessage } from './errorMessages.js';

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
