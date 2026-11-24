import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  mapCheckinResponse,
  mapCheckinError,
  shouldIgnore,
  isNetworkError,
} from './scanResult.js';
import { formatTimeHHmm } from './checkinWindow.js';

describe('scanResult', () => {
  it('maps 200 check-in response to green card with holder and ticket type', () => {
    const mapped = mapCheckinResponse({
      ticketId: 't1',
      holderName: 'Nguyễn Văn A',
      ticketTypeName: 'VIP',
      status: 'USED',
    });

    assert.equal(mapped.tone, 'green');
    assert.equal(mapped.title, 'Mời vào');
    assert.equal(mapped.detail, 'Nguyễn Văn A • VIP');
  });

  it('maps TICKET_ALREADY_CHECKED_IN to yellow card with HH:mm', () => {
    const checkedInAt = new Date(2026, 10, 24, 18, 15, 0).toISOString();
    const mapped = mapCheckinError({
      response: {
        status: 409,
        data: { code: 'TICKET_ALREADY_CHECKED_IN', message: 'Already used', checkedInAt },
      },
    });

    assert.equal(mapped.tone, 'yellow');
    assert.equal(mapped.title, `Đã check-in lúc ${formatTimeHHmm(checkedInAt)}`);
  });

  it('maps red error codes cleanly', () => {
    const opensAt = new Date(2026, 10, 24, 16, 0, 0).toISOString();
    const closesAt = new Date(2026, 10, 24, 19, 30, 0).toISOString();

    assert.deepEqual(
      mapCheckinError({ response: { status: 400, data: { code: 'TICKET_NOT_VALID' } } }).tone,
      'red'
    );
    assert.equal(
      mapCheckinError({ response: { status: 400, data: { code: 'QR_INVALID' } } }).title,
      'Vé không hợp lệ'
    );
    assert.equal(
      mapCheckinError({ response: { status: 400, data: { code: 'QR_EXPIRED' } } }).title,
      'Mã QR đã hết hạn'
    );
    assert.equal(
      mapCheckinError({ response: { status: 409, data: { code: 'CHECKIN_NOT_OPEN', opensAt } } }).title,
      `Ngoài giờ check-in (mở ${formatTimeHHmm(opensAt)})`
    );
    assert.equal(
      mapCheckinError({ response: { status: 409, data: { code: 'CHECKIN_CLOSED', closesAt } } }).title,
      `Ngoài giờ check-in (đóng ${formatTimeHHmm(closesAt)})`
    );
    assert.equal(
      mapCheckinError({ response: { status: 409, data: { code: 'EVENT_CANCELLED' } } }).title,
      'Sự kiện đã huỷ'
    );
    assert.equal(
      mapCheckinError({ response: { status: 403, data: { code: 'TICKET_ACCESS_DENIED' } } }).tone,
      'red'
    );
  });

  it('ignores empty payloads and duplicates within 3 seconds', () => {
    const last = { payload: 'PPQ1.abc', atMs: 10000 };
    assert.equal(shouldIgnore('', last, 11000), true);
    assert.equal(shouldIgnore('   ', last, 11000), true);
    assert.equal(shouldIgnore('PPQ1.abc', last, 11000), true);
    assert.equal(shouldIgnore('PPQ1.abc', last, 12999), true);
    assert.equal(shouldIgnore('PPQ1.abc', last, 13000), false);
    assert.equal(shouldIgnore('PPQ1.xyz', last, 11000), false);
    assert.equal(shouldIgnore('PPQ1.abc', null, 11000), false);
  });

  it('detects network errors without HTTP response', () => {
    assert.equal(isNetworkError({ code: 'ERR_NETWORK', message: 'Network Error' }), true);
    assert.equal(isNetworkError({ apiError: { status: 0 } }), true);
    assert.equal(isNetworkError({ response: { status: 400 } }), false);
  });
});
