import test from 'node:test';
import assert from 'node:assert/strict';
import {
  mapGuestQrResponse,
  mapGuestQrError,
  MISSING_LINK_MESSAGE,
  REVOKED_LINK_MESSAGE,
  NETWORK_ERROR_MESSAGE,
} from './guestQr.js';

test('mapGuestQrResponse maps ACTIVE response with payload and ttl', () => {
  const mapped = mapGuestQrResponse({
    ticketId: 't-1',
    ticketCode: 'TCK-1001',
    eventId: 'evt-1',
    ticketTypeName: 'VIP',
    holderName: 'Nguyen Van A',
    holderEmail: 'guest@example.com',
    status: 'ACTIVE',
    checkedInAt: null,
    payload: 'PPQ1.abc',
    ttlSeconds: 60,
    expiresAt: '2026-11-24T10:01:00.000Z',
  });

  assert.equal(mapped.kind, 'ACTIVE');
  assert.equal(mapped.payload, 'PPQ1.abc');
  assert.equal(mapped.ttlSeconds, 60);
  assert.equal(mapped.expiresAt, '2026-11-24T10:01:00.000Z');
  assert.equal(mapped.ticket.ticketCode, 'TCK-1001');
  assert.equal(mapped.ticket.holderEmail, 'guest@example.com');
});

test('mapGuestQrResponse maps USED response to checked-in state with HH:mm', () => {
  const checkedInAt = new Date(2026, 10, 24, 14, 7, 0).toISOString();
  const mapped = mapGuestQrResponse({
    ticketId: 't-1',
    ticketCode: 'TCK-1001',
    eventId: 'evt-1',
    ticketTypeName: 'VIP',
    holderName: 'Nguyen Van A',
    holderEmail: 'guest@example.com',
    status: 'USED',
    checkedInAt,
    payload: null,
    ttlSeconds: null,
    expiresAt: null,
  });

  assert.equal(mapped.kind, 'USED');
  assert.equal(mapped.checkedInAt, checkedInAt);
  assert.equal(mapped.message, 'Đã check-in lúc 14:07');
});

test('mapGuestQrResponse maps missing or non-active payload to INVALID', () => {
  assert.equal(mapGuestQrResponse(null).kind, 'INVALID');
  assert.equal(
    mapGuestQrResponse({ status: 'ACTIVE', payload: '' }).kind,
    'INVALID'
  );
  assert.equal(
    mapGuestQrResponse({ status: 'CANCELLED', payload: null }).kind,
    'INVALID'
  );
});

test('mapGuestQrError maps 410 revoked, 400 invalid, and network errors', () => {
  const revoked = mapGuestQrError({
    response: { status: 410, data: { code: 'TICKET_LINK_REVOKED' } },
  });
  assert.equal(revoked.kind, 'REVOKED');
  assert.equal(revoked.message, REVOKED_LINK_MESSAGE);

  const revokedNormalized = mapGuestQrError({
    apiError: { status: 410, code: 'TICKET_LINK_REVOKED', message: 'Ticket link revoked' },
  });
  assert.equal(revokedNormalized.kind, 'REVOKED');
  assert.equal(revokedNormalized.message, REVOKED_LINK_MESSAGE);
  assert.ok(!revokedNormalized.message.includes('Ticket link revoked'));

  const invalid = mapGuestQrError({
    response: { status: 400, data: { code: 'TICKET_LINK_INVALID' } },
  });
  assert.equal(invalid.kind, 'INVALID');
  assert.equal(invalid.message, MISSING_LINK_MESSAGE);

  const network = mapGuestQrError({ code: 'ERR_NETWORK', message: 'Network Error' });
  assert.equal(network.kind, 'NETWORK');
  assert.equal(network.message, NETWORK_ERROR_MESSAGE);

  const serverDown = mapGuestQrError({ apiError: { status: 503, code: 'SERVICE_UNAVAILABLE' } });
  assert.equal(serverDown.kind, 'NETWORK');
  const busy = { kind: 'NETWORK', message: 'Hệ thống đang bận, vui lòng thử lại sau giây lát.' };
  assert.deepEqual(mapGuestQrError({ response: { status: 429 } }), busy);
  assert.deepEqual(mapGuestQrError({ apiError: { status: 400, code: 'GATEWAY_RATE_LIMITED' } }), busy);
});
