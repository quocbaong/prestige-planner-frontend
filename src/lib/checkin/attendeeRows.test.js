import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  formatCheckinTime,
  resolveTicketCheckinStatus,
  buildAttendeeRows,
  applyCheckedInEvent,
  sumTicketMetrics,
  metricsForEvent,
  eventCanHaveAttendees,
  withRateLimitRetry,
} from './attendeeRows.js';

describe('attendeeRows', () => {
  it('keeps only CONFIRMED registrations and creates one row per joined ticket', () => {
    const registrations = [
      { id: 'reg-1', status: 'CONFIRMED', attendeeName: 'Nguyễn Văn A', attendeeEmail: 'a@example.com' },
      { id: 'reg-2', status: 'PENDING', attendeeName: 'Chờ Thanh Toán', attendeeEmail: 'pending@example.com' },
      { id: 'reg-3', status: 'CANCELLED', attendeeName: 'Đã Huỷ', attendeeEmail: 'cancel@example.com' },
    ];
    const ticketRows = [
      {
        id: 't-1',
        registrationId: 'reg-1',
        ticketCode: 'TKT-1',
        ticketTypeName: 'Early Bird',
        status: 'ACTIVE',
        checkedInAt: null,
        holderName: 'Nguyễn Văn A',
      },
      {
        id: 't-2',
        registrationId: 'reg-1',
        ticketCode: 'TKT-2',
        ticketTypeName: 'VIP Lounge',
        status: 'USED',
        checkedInAt: new Date(2026, 10, 24, 18, 5, 0).toISOString(),
        holderName: 'Trần Thị B',
      },
      {
        id: 't-3',
        registrationId: 'reg-2',
        ticketCode: 'TKT-3',
        ticketTypeName: 'VIP Lounge',
        status: 'ACTIVE',
        checkedInAt: null,
        holderName: 'Chờ Thanh Toán',
      },
      {
        id: 't-4',
        registrationId: 'reg-3',
        ticketCode: 'TKT-4',
        ticketTypeName: 'Standard',
        status: 'CANCELLED',
        checkedInAt: null,
        holderName: 'Đã Huỷ',
      },
    ];

    const rows = buildAttendeeRows(registrations, ticketRows, {
      event: { id: 'ev-1', title: 'Tech Summit', endDate: '2099-01-01T00:00:00Z' },
      now: new Date('2026-11-24T12:00:00Z'),
    });

    assert.equal(rows.length, 2);
    assert.equal(rows[0].ticketId, 't-1');
    assert.equal(rows[0].name, 'Nguyễn Văn A');
    assert.equal(rows[0].buyerName, 'Nguyễn Văn A');
    assert.equal(rows[0].buyerEmail, 'a@example.com');
    assert.equal(rows[0].ticketType, 'Early Bird');
    assert.equal(rows[0].status, 'Chưa Check-in');
    assert.equal(rows[0].time, '--:--');

    assert.equal(rows[1].ticketId, 't-2');
    assert.equal(rows[1].name, 'Trần Thị B');
    assert.equal(rows[1].buyerName, 'Nguyễn Văn A');
    assert.equal(rows[1].buyerEmail, 'a@example.com');
    assert.equal(rows[1].ticketType, 'VIP Lounge');
    assert.equal(rows[1].status, 'Đã Check-in');
    assert.equal(rows[1].time, '18:05 24/11');
  });

  it('marks ACTIVE tickets as Vắng mặt only after event endDate', () => {
    const endDate = '2026-11-24T10:00:00Z';
    assert.equal(
      resolveTicketCheckinStatus('ACTIVE', endDate, new Date('2026-11-24T09:59:59Z')),
      'Chưa Check-in'
    );
    assert.equal(
      resolveTicketCheckinStatus('ACTIVE', endDate, new Date('2026-11-24T10:00:01Z')),
      'Vắng mặt'
    );
    assert.equal(
      resolveTicketCheckinStatus('USED', endDate, new Date('2026-11-24T10:00:01Z')),
      'Đã Check-in'
    );
  });

  it('applies realtime event:attendee-checked-in update by ticketId', () => {
    const initial = [
      {
        id: 'ticket-t1',
        ticketId: 't1',
        eventId: 'ev-1',
        status: 'Chưa Check-in',
        ticketStatus: 'ACTIVE',
        time: '--:--',
        checkedInAt: null,
      },
      {
        id: 'ticket-t2',
        ticketId: 't2',
        eventId: 'ev-1',
        status: 'Chưa Check-in',
        ticketStatus: 'ACTIVE',
        time: '--:--',
        checkedInAt: null,
      },
    ];

    const stamp = new Date(2026, 10, 24, 19, 30, 0).toISOString();
    const updated = applyCheckedInEvent(initial, {
      eventId: 'ev-1',
      ticketId: 't1',
      checkedInAt: stamp,
    });

    assert.equal(updated[0].status, 'Đã Check-in');
    assert.equal(updated[0].ticketStatus, 'USED');
    assert.equal(updated[0].checkedInAt, stamp);
    assert.equal(updated[0].time, formatCheckinTime(stamp));
    assert.equal(updated[1].status, 'Chưa Check-in');
  });

  it('sums ticket metrics across events and computes checkinRate', () => {
    const summed = sumTicketMetrics([
      { soldTickets: 10, activeTickets: 6, checkedInTickets: 4, cancelledTickets: 1 },
      { soldTickets: 10, activeTickets: 4, checkedInTickets: 6, cancelledTickets: 0 },
    ]);

    assert.deepEqual(summed, {
      soldTickets: 20,
      activeTickets: 10,
      checkedInTickets: 10,
      cancelledTickets: 1,
      checkinRate: 50,
    });
  });
});

describe('attendee page loading', () => {
  const regs = [{ id: 'r1', status: 'CONFIRMED', attendeeName: 'An', attendeeEmail: 'an@example.test' }];
  const tickets = [
    { id: 't1', registrationId: 'r1', status: 'ACTIVE', ticketTypeName: 'Vé thường' },
    { id: 't2', registrationId: 'r1', status: 'USED', checkedInAt: '2026-11-24T17:00:00Z', ticketTypeName: 'Vé thường' },
  ];

  it('shows unused tickets of a cancelled event as cancelled, keeps real check-ins', () => {
    const rows = buildAttendeeRows(regs, tickets, { event: { id: 'e', title: 'E', status: 'CANCELLED' } });
    assert.deepEqual(rows.map((r) => r.status), ['Đã huỷ', 'Đã Check-in']);
    const live = buildAttendeeRows(regs, tickets, { event: { id: 'e', title: 'E', status: 'PUBLISHED' } });
    assert.equal(live[0].status, 'Chưa Check-in');
  });

  it('counts the active tickets of a cancelled event as cancelled', () => {
    const m = { soldTickets: 3, activeTickets: 2, checkedInTickets: 1, cancelledTickets: 0 };
    assert.deepEqual(metricsForEvent({ status: 'CANCELLED' }, m),
      { soldTickets: 3, activeTickets: 0, checkedInTickets: 1, cancelledTickets: 2 });
    assert.equal(metricsForEvent({ status: 'PUBLISHED' }, m), m);
    assert.equal(metricsForEvent({ status: 'CANCELLED' }, null), null);
  });

  it('skips draft events only', () => {
    assert.equal(eventCanHaveAttendees({ status: 'DRAFT' }), false);
    for (const status of ['PUBLISHED', 'COMPLETED', 'CANCELLED']) assert.equal(eventCanHaveAttendees({ status }), true);
  });

  it('retries once after a 429, honouring Retry-After with a cap', async () => {
    const waits = [];
    const sleep = async (ms) => { waits.push(ms); };
    const tooMany = (retryAfter) => Object.assign(new Error('429'), { response: { status: 429, headers: { 'retry-after': retryAfter } } });

    let calls = 0;
    const ok = await withRateLimitRetry(async () => { calls += 1; if (calls === 1) throw tooMany('7'); return 'data'; }, { sleep });
    assert.equal(ok, 'data');
    assert.deepEqual(waits, [7000]);

    waits.length = 0;
    calls = 0;
    await withRateLimitRetry(async () => { calls += 1; if (calls === 1) throw tooMany('600'); return 'x'; }, { sleep });
    assert.deepEqual(waits, [30000]);

    await assert.rejects(withRateLimitRetry(async () => { throw tooMany('1'); }, { sleep }), /429/);

    const notFound = Object.assign(new Error('404'), { response: { status: 404 } });
    calls = 0;
    await assert.rejects(withRateLimitRetry(async () => { calls += 1; throw notFound; }, { sleep }), /404/);
    assert.equal(calls, 1);
  });
});
