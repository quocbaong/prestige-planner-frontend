import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  BOOKING_STATUS,
  getBookingStatusMeta,
  acceptanceRemaining,
  canCancel,
  hasOpenShortfall,
  isDepositPaid,
  formatBookingDateTime,
  formatChartAxisAmount,
  normalizeBookingPaymentKind,
  buildBookingCheckoutPath,
  isBookingPaymentCompleted,
  computeRemainingSeconds,
  formatCountdown,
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

describe('isDepositPaid', () => {
  it('returns false for REQUESTED and ACCEPTED when depositPaidAt is absent', () => {
    assert.equal(isDepositPaid({ status: 'REQUESTED', depositAmount: 9000, depositPaidAt: null }), false);
    assert.equal(isDepositPaid({ status: 'ACCEPTED', depositAmount: 9000, depositPaidAt: null }), false);
    assert.equal(isDepositPaid({ status: 'CANCELLED', depositAmount: 9000, depositPaidAt: null }), false);
    assert.equal(isDepositPaid(null), false);
  });

  it('returns true when depositPaidAt is present regardless of status', () => {
    assert.equal(
      isDepositPaid({ status: 'CANCELLED', depositPaidAt: '2026-11-23T11:21:03.895064Z' }),
      true
    );
    assert.equal(
      isDepositPaid({ status: 'ACCEPTED', depositPaidAt: '2026-11-23T14:55:52.505191Z' }),
      true
    );
  });

  it('returns true for statuses past deposit payment even if depositPaidAt is omitted', () => {
    for (const status of ['CONFIRMED', 'IN_PROGRESS', 'COMPLETED', 'WORK_ACCEPTED', 'DISPUTED', 'REFUNDED']) {
      assert.equal(isDepositPaid({ status, depositPaidAt: null }), true, `expected ${status} to be paid`);
    }
  });
});

describe('formatBookingDateTime', () => {
  it('formats UTC ISO timestamps in Vietnam time (UTC+7) as HH:mm DD/MM/YYYY', () => {
    assert.equal(formatBookingDateTime('2026-11-23T15:00:00Z'), '22:00 23/11/2026');
    assert.equal(formatBookingDateTime('2026-11-23T11:34:19Z'), '18:34 23/11/2026');
    assert.equal(formatBookingDateTime('2026-11-23T18:30:00Z'), '01:30 24/11/2026');
  });

  it('preserves non-ISO display strings and uses fallback for empty values', () => {
    assert.equal(formatBookingDateTime('Theo thỏa thuận'), 'Theo thỏa thuận');
    assert.equal(formatBookingDateTime('23/11/2026 (08:00 - 17:00)'), '23/11/2026 (08:00 - 17:00)');
    assert.equal(formatBookingDateTime(null, 'Theo thỏa thuận'), 'Theo thỏa thuận');
    assert.equal(formatBookingDateTime('', '--'), '--');
  });
});

describe('formatChartAxisAmount', () => {
  it('picks đ, k, or M unit by magnitude and never produces repeated ticks', () => {
    // Under 1,000 đ
    const smallTicks = [0, 200, 400, 600, 800];
    const smallLabels = smallTicks.map((v) => formatChartAxisAmount(v, 800));
    assert.deepEqual(smallLabels, ['0 đ', '200 đ', '400 đ', '600 đ', '800 đ']);
    assert.equal(new Set(smallLabels).size, smallLabels.length);

    // Thousands (e.g. 120,000 đ live test data)
    const kTicks = [0, 30000, 60000, 90000, 120000];
    const kLabels = kTicks.map((v) => formatChartAxisAmount(v, 120000));
    assert.deepEqual(kLabels, ['0', '30k', '60k', '90k', '120k']);
    assert.equal(new Set(kLabels).size, kLabels.length);

    // Low thousands with fractional k
    const lowKTicks = [0, 500, 1000, 1500, 2000];
    const lowKLabels = lowKTicks.map((v) => formatChartAxisAmount(v, 2000));
    assert.deepEqual(lowKLabels, ['0', '0.5k', '1k', '1.5k', '2k']);
    assert.equal(new Set(lowKLabels).size, lowKLabels.length);

    // Millions with fractional M (prevents repeated 0M/1M)
    const lowMTicks = [0, 400000, 800000, 1200000, 1600000];
    const lowMLabels = lowMTicks.map((v) => formatChartAxisAmount(v, 1600000));
    assert.deepEqual(lowMLabels, ['0', '0.4M', '0.8M', '1.2M', '1.6M']);
    assert.equal(new Set(lowMLabels).size, lowMLabels.length);

    // Large millions
    const bigMTicks = [0, 5000000, 10000000, 15000000, 20000000];
    const bigMLabels = bigMTicks.map((v) => formatChartAxisAmount(v, 20000000));
    assert.deepEqual(bigMLabels, ['0', '5M', '10M', '15M', '20M']);
    assert.equal(new Set(bigMLabels).size, bigMLabels.length);
  });
});

describe('booking checkout helpers', () => {
  it('normalizes payment kind and builds the in-app checkout route', () => {
    assert.equal(normalizeBookingPaymentKind('deposit'), 'deposit');
    assert.equal(normalizeBookingPaymentKind('SHORTFALL'), 'shortfall');
    assert.equal(normalizeBookingPaymentKind('unknown'), 'deposit');
    assert.equal(normalizeBookingPaymentKind(null), 'deposit');

    assert.equal(
      buildBookingCheckoutPath('BKG-2026-011', 'deposit'),
      '/organizer/services/bookings/BKG-2026-011/pay?kind=deposit'
    );
    assert.equal(
      buildBookingCheckoutPath('BKG-2026-011', 'shortfall'),
      '/organizer/services/bookings/BKG-2026-011/pay?kind=shortfall'
    );
  });

  it('detects whether deposit or shortfall payment is completed based on *PaidAt', () => {
    const unpaid = { status: 'ACCEPTED', depositPaidAt: null, shortfallPaidAt: null };
    const depositPaid = {
      status: 'CONFIRMED',
      depositPaidAt: '2026-11-23T14:55:52Z',
      shortfallPaidAt: null,
    };
    const shortfallPaid = {
      status: 'WORK_ACCEPTED',
      depositPaidAt: '2026-11-23T14:55:52Z',
      shortfallPaidAt: '2026-11-23T15:07:21Z',
    };

    assert.equal(isBookingPaymentCompleted(null, 'deposit'), false);
    assert.equal(isBookingPaymentCompleted(unpaid, 'deposit'), false);
    assert.equal(isBookingPaymentCompleted(depositPaid, 'deposit'), true);
    assert.equal(isBookingPaymentCompleted(depositPaid, 'shortfall'), false);
    assert.equal(isBookingPaymentCompleted(shortfallPaid, 'shortfall'), true);
  });

  it('computes countdown seconds from epoch-seconds expiredAt and formats MM:SS', () => {
    const nowMs = 1_700_000_000_000; // 1700000000s
    assert.equal(computeRemainingSeconds(1_700_000_600, nowMs), 600);
    assert.equal(computeRemainingSeconds(1_699_999_900, nowMs), 0);
    assert.equal(computeRemainingSeconds(null, nowMs, 900), 900);

    assert.equal(formatCountdown(605), '10:05');
    assert.equal(formatCountdown(59), '00:59');
    assert.equal(formatCountdown(0), '00:00');
    assert.equal(formatCountdown(-10), '00:00');
  });
});
