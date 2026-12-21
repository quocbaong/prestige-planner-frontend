import test from 'node:test';
import assert from 'node:assert/strict';
import {
  nextRefreshDelayMs,
  mapQrError,
  formatCheckedIn,
  formatTransferLocked,
  getTransferErrorMessage,
  getSecondsRemaining,
  resolveLocalExpiresAtMs,
  isQrStale,
} from './dynamicQr.js';
import { normalizeApiError } from '../errorMessages.js';

test('nextRefreshDelayMs asks again 1s after expiry with zero jitter, preferring the server ttl', () => {
  const now = Date.parse('2026-11-24T10:00:00.000Z');

  assert.equal(
    nextRefreshDelayMs({ expiresAt: '2026-11-24T10:00:45.000Z', ttlSeconds: 45 }, now, () => 0),
    46000
  );

  // A device clock 2 s ahead of the server must not make the page ask before the server has a new code.
  assert.equal(
    nextRefreshDelayMs({ expiresAt: '2026-11-24T10:00:02.000Z', ttlSeconds: 4 }, now, () => 0),
    5000
  );

  assert.equal(nextRefreshDelayMs({ expiresAt: '2026-11-24T10:00:10.000Z' }, now, () => 0), 11000);
  assert.equal(nextRefreshDelayMs({ expiresAt: '2026-11-24T09:59:50.000Z' }, now, () => 1), 1000);
  assert.equal(nextRefreshDelayMs({ ttlSeconds: 0 }, now, () => 1), 1000);
  assert.equal(nextRefreshDelayMs({ ttlSeconds: 15 }, now, () => 0), 16000);
  assert.equal(nextRefreshDelayMs(null, now, () => 1), 1000);
});

test('nextRefreshDelayMs spreads refreshes across 1 to 4.5 seconds after expiry', () => {
  const response = { ttlSeconds: 60 };
  assert.equal(nextRefreshDelayMs(response, 0, () => 0), 61000);
  assert.equal(nextRefreshDelayMs(response, 0, () => 0.5), 62750);
  assert.equal(nextRefreshDelayMs(response, 0, () => 1), 64500);
});

test('nextRefreshDelayMs clamps invalid jitter samples and bounds the default delay', () => {
  const response = { ttlSeconds: 60 };
  assert.equal(nextRefreshDelayMs(response, 0, () => -1), 61000);
  assert.equal(nextRefreshDelayMs(response, 0, () => NaN), 61000);
  assert.equal(nextRefreshDelayMs(response, 0, () => 2), 64500);
  const delay = nextRefreshDelayMs(response);
  assert.ok(delay >= 61000 && delay <= 64500);
});

test('resolveLocalExpiresAtMs anchors server TTL to the device clock and falls back to expiry', () => {
  const now = Date.parse('2026-11-24T10:00:20Z');
  const expiresAt = '2026-11-24T10:01:00Z';
  assert.equal(resolveLocalExpiresAtMs({ ttlSeconds: 60, expiresAt }, now), now + 60000);
  assert.equal(resolveLocalExpiresAtMs({ ttlSeconds: 0, expiresAt }, now), now + 40000);
  assert.equal(resolveLocalExpiresAtMs({ ttlSeconds: Infinity, expiresAt: now }, now), now);
  assert.equal(resolveLocalExpiresAtMs({ expiresAt: 'invalid' }), null);
  assert.equal(resolveLocalExpiresAtMs(null), null);
});

test('isQrStale clears a QR exactly eight seconds after expiry', () => {
  const expiry = Date.parse('2026-11-24T10:01:00Z');
  assert.equal(isQrStale(expiry, expiry + 7999), false);
  assert.equal(isQrStale(expiry, expiry + 8000), true);
  assert.equal(isQrStale(new Date(expiry).toISOString(), expiry + 8001), true);
  assert.equal(isQrStale(null), false);
  assert.equal(isQrStale('invalid'), false);
});

test('getSecondsRemaining computes remaining whole seconds from expiresAt', () => {
  const now = Date.parse('2026-11-24T10:00:00.000Z');
  assert.equal(getSecondsRemaining('2026-11-24T10:00:25.100Z', now), 26);
  assert.equal(getSecondsRemaining('2026-11-24T09:59:55.000Z', now), 0);
  assert.equal(getSecondsRemaining(null, now), 0);
});

test('mapQrError maps backend conflict, forbidden and network errors', () => {
  assert.deepEqual(
    mapQrError({ response: { status: 409, data: { code: 'TICKET_TRANSFERRED' } } }),
    { kind: 'TRANSFERRED' }
  );

  assert.deepEqual(
    mapQrError({
      response: {
        status: 409,
        data: { code: 'TICKET_ALREADY_CHECKED_IN', checkedInAt: '2026-11-24T12:34:00Z' },
      },
    }),
    { kind: 'CHECKED_IN', checkedInAt: '2026-11-24T12:34:00Z' }
  );

  assert.deepEqual(
    mapQrError({
      apiError: {
        status: 409,
        code: 'TICKET_ALREADY_CHECKED_IN',
        details: { checkedInAt: '2026-11-24T12:34:00Z' },
      },
    }),
    { kind: 'CHECKED_IN', checkedInAt: '2026-11-24T12:34:00Z' }
  );

  assert.deepEqual(
    mapQrError({ response: { status: 409, data: { code: 'TICKET_NOT_VALID' } } }),
    { kind: 'INVALID' }
  );

  assert.deepEqual(
    mapQrError({ response: { status: 403, data: { code: 'TICKET_ACCESS_DENIED' } } }),
    { kind: 'FORBIDDEN' }
  );

  assert.deepEqual(mapQrError({ code: 'ERR_NETWORK', message: 'Network Error' }), {
    kind: 'NETWORK',
  });
  assert.deepEqual(mapQrError({ response: { status: 429 } }), { kind: 'NETWORK' });
  assert.deepEqual(mapQrError({ apiError: { status: 400, code: 'GATEWAY_RATE_LIMITED' } }), { kind: 'NETWORK' });
});

test('formatCheckedIn formats local HH:mm or falls back cleanly', () => {
  const sample = new Date(2026, 10, 24, 9, 5, 0);
  assert.equal(formatCheckedIn(sample.toISOString()), 'Đã check-in lúc 09:05');
  assert.equal(formatCheckedIn(null), 'Đã check-in');
  assert.equal(formatCheckedIn('not-a-date'), 'Đã check-in');
});

test('formatTransferLocked and getTransferErrorMessage handle TRANSFER_LOCKED', () => {
  const locked = new Date(2026, 10, 24, 17, 30, 0);
  assert.equal(
    formatTransferLocked(locked.toISOString()),
    'Đã khoá chuyển nhượng từ 17:30'
  );
  assert.equal(formatTransferLocked(null), 'Đã khoá chuyển nhượng');

  assert.equal(
    getTransferErrorMessage({
      response: {
        status: 409,
        data: { code: 'TRANSFER_LOCKED', lockedFrom: locked.toISOString() },
      },
    }),
    'Đã khoá chuyển nhượng từ 17:30'
  );
});

test('getTransferErrorMessage and mapQrError read extra fields from normalized errors', () => {
  const locked = new Date(2026, 10, 25, 9, 0, 0);
  const transferRaw = {
    response: {
      status: 409,
      data: {
        code: 'TRANSFER_LOCKED',
        message: 'Transfer locked',
        correlationId: 'corr-1',
        details: [],
        lockedFrom: locked.toISOString(),
      },
    },
  };
  const transferNormalized = normalizeApiError(transferRaw, 'corr-1');
  const transferErr = {
    ...transferRaw,
    apiError: transferNormalized,
    response: { status: 409, data: transferNormalized },
  };

  assert.equal(getTransferErrorMessage(transferErr), 'Đã khoá chuyển nhượng từ 09:00');
  assert.equal(
    getTransferErrorMessage({ apiError: transferNormalized }),
    'Đã khoá chuyển nhượng từ 09:00'
  );

  const checkedInRaw = {
    response: {
      status: 409,
      data: {
        code: 'TICKET_ALREADY_CHECKED_IN',
        message: 'Already checked in',
        correlationId: 'corr-2',
        details: [],
        checkedInAt: '2026-11-25T09:41:12Z',
      },
    },
  };
  const checkedInNormalized = normalizeApiError(checkedInRaw, 'corr-2');
  const checkedInErr = {
    ...checkedInRaw,
    apiError: checkedInNormalized,
    response: { status: 409, data: checkedInNormalized },
  };

  assert.deepEqual(mapQrError(checkedInErr), {
    kind: 'CHECKED_IN',
    checkedInAt: '2026-11-25T09:41:12Z',
  });
  assert.deepEqual(mapQrError({ apiError: checkedInNormalized }), {
    kind: 'CHECKED_IN',
    checkedInAt: '2026-11-25T09:41:12Z',
  });
});
