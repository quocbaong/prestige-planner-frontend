import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  BOOKING_STATUS,
  getBookingStatusMeta,
  acceptanceRemaining,
  canCancel,
  hasOpenShortfall,
} from './bookingStatus.js';

describe('BOOKING_STATUS and getBookingStatusMeta', () => {
  it('defines labels and badges for every K2 booking state', () => {
    const states = [
      'REQUESTED',
      'ACCEPTED',
      'CONFIRMED',
      'IN_PROGRESS',
      'COMPLETED',
      'WORK_ACCEPTED',
      'DISPUTED',
      'REFUNDED',
      'CANCELLED',
    ];
    for (const state of states) {
      assert.ok(BOOKING_STATUS[state], `missing status ${state}`);
      assert.equal(typeof BOOKING_STATUS[state].label, 'string');
      assert.ok(BOOKING_STATUS[state].label.length > 0);
      assert.equal(typeof BOOKING_STATUS[state].badge, 'string');
      assert.ok(BOOKING_STATUS[state].badge.length > 0);
    }

    assert.equal(BOOKING_STATUS.ACCEPTED.label, 'Vendor đã tiếp nhận – chờ đặt cọc');
    assert.equal(BOOKING_STATUS.CONFIRMED.label, 'Đã cọc');
    assert.equal(BOOKING_STATUS.COMPLETED.label, 'Chờ nghiệm thu');
    assert.equal(BOOKING_STATUS.WORK_ACCEPTED.label, 'Đã nghiệm thu');
    assert.equal(BOOKING_STATUS.DISPUTED.label, 'Đang khiếu nại');
    assert.equal(BOOKING_STATUS.REFUNDED.label, 'Đã hoàn tiền cọc');
  });

  it('distinguishes manual vs auto-accepted WORK_ACCEPTED and SYSTEM vs manual CANCELLED', () => {
    assert.equal(
      getBookingStatusMeta({ status: 'WORK_ACCEPTED', autoAccepted: false }).label,
      'Đã nghiệm thu'
    );
    assert.equal(
      getBookingStatusMeta({ status: 'WORK_ACCEPTED', autoAccepted: true }).label,
      'Tự động nghiệm thu'
    );
    assert.equal(
      getBookingStatusMeta({ status: 'CANCELLED', cancelledBy: 'ORGANIZER' }).label,
      'Đã hủy'
    );
    assert.equal(
      getBookingStatusMeta({ status: 'CANCELLED', cancelledBy: 'SYSTEM' }).label,
      'Hết hạn (chưa đặt cọc)'
    );
  });
});

describe('acceptanceRemaining', () => {
  it('returns remaining hours and minutes when deadline is in the future', () => {
    const nowMs = Date.parse('2026-11-23T10:00:00Z');
    const deadlineIso = '2026-11-24T11:30:00Z';
    assert.deepEqual(acceptanceRemaining(deadlineIso, nowMs), {
      expired: false,
      hours: 25,
      minutes: 30,
    });
  });

  it('returns expired when deadline is in the past or reached', () => {
    const nowMs = Date.parse('2026-11-24T12:00:00Z');
    assert.deepEqual(acceptanceRemaining('2026-11-24T11:30:00Z', nowMs), {
      expired: true,
      hours: 0,
      minutes: 0,
    });
    assert.deepEqual(acceptanceRemaining('2026-11-24T12:00:00Z', nowMs), {
      expired: true,
      hours: 0,
      minutes: 0,
    });
  });

  it('returns expired when deadline is missing or invalid', () => {
    assert.deepEqual(acceptanceRemaining(null, 1000), { expired: true, hours: 0, minutes: 0 });
    assert.deepEqual(acceptanceRemaining('invalid-date', 1000), { expired: true, hours: 0, minutes: 0 });
  });
});

describe('canCancel', () => {
  const nowMs = Date.parse('2026-11-23T10:00:00Z');
  const futureStart = '2026-11-25T10:00:00Z';
  const pastStart = '2026-11-22T10:00:00Z';

  it('allows cancellation before event start for REQUESTED/ACCEPTED/CONFIRMED/IN_PROGRESS', () => {
    for (const status of ['REQUESTED', 'ACCEPTED', 'CONFIRMED', 'IN_PROGRESS']) {
      assert.equal(canCancel({ status, eventStartAt: futureStart }, nowMs), true);
    }
  });

  it('disallows cancellation at or after event start', () => {
    assert.equal(canCancel({ status: 'CONFIRMED', eventStartAt: pastStart }, nowMs), false);
    assert.equal(canCancel({ status: 'CONFIRMED', eventStartAt: '2026-11-23T10:00:00Z' }, nowMs), false);
  });

  it('disallows cancellation for COMPLETED/WORK_ACCEPTED/DISPUTED/REFUNDED/CANCELLED even before event start', () => {
    for (const status of ['COMPLETED', 'WORK_ACCEPTED', 'DISPUTED', 'REFUNDED', 'CANCELLED']) {
      assert.equal(canCancel({ status, eventStartAt: futureStart }, nowMs), false);
    }
  });

  it('returns false when booking or eventStartAt is missing', () => {
    assert.equal(canCancel(null, nowMs), false);
    assert.equal(canCancel({ status: 'REQUESTED' }, nowMs), false);
  });
});

describe('hasOpenShortfall', () => {
  it('returns true when shortfallAmount > 0 and shortfallPaidAt is absent', () => {
    assert.equal(hasOpenShortfall({ shortfallAmount: 500000, shortfallPaidAt: null }), true);
    assert.equal(hasOpenShortfall({ shortfallAmount: 1 }), true);
  });

  it('returns false when shortfall is paid or zero/absent', () => {
    assert.equal(
      hasOpenShortfall({ shortfallAmount: 500000, shortfallPaidAt: '2026-11-23T12:00:00Z' }),
      false
    );
    assert.equal(hasOpenShortfall({ shortfallAmount: 0, shortfallPaidAt: null }), false);
    assert.equal(hasOpenShortfall({ shortfallAmount: null }), false);
    assert.equal(hasOpenShortfall(null), false);
  });
});
