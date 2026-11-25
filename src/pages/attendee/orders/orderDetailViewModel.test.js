import test from 'node:test';
import assert from 'node:assert/strict';
import {
  maskEmail,
  isNotFoundOrderError,
  formatOrderAmount,
  formatOrderDateTime,
  buildOrderDetailViewModel,
} from './orderDetailViewModel.js';

test('maskEmail masks local part to first char + ***@domain', () => {
  assert.equal(maskEmail('bao.nguyen@gmail.com'), 'b***@gmail.com');
  assert.equal(maskEmail(' a@example.org '), 'a***@example.org');
  assert.equal(maskEmail('invalid-email'), null);
  assert.equal(maskEmail('@domain.com'), null);
  assert.equal(maskEmail(null), null);
});

test('isNotFoundOrderError collapses 403 and 404 into true and leaves other errors false', () => {
  assert.equal(isNotFoundOrderError({ response: { status: 403 } }), true);
  assert.equal(isNotFoundOrderError({ response: { status: 404 } }), true);
  assert.equal(isNotFoundOrderError({ apiError: { status: 403 } }), true);
  assert.equal(isNotFoundOrderError({ status: 404 }), true);
  assert.equal(isNotFoundOrderError({ response: { status: 500 } }), false);
  assert.equal(isNotFoundOrderError(new Error('Network Error')), false);
});

test('buildOrderDetailViewModel maps order, verbatim status, timestamps, event link and tickets without QR or ticketCode', () => {
  const vm = buildOrderDetailViewModel({
    id: 'reg-123',
    orderNumber: 'ORD-2026-0001',
    status: 'CONFIRMED',
    eventId: 'evt-9',
    eventSlug: 'tech-summit',
    eventTitle: 'Tech Summit 2026',
    eventStartDate: '2026-12-01T09:00:00Z',
    eventVenue: 'GEM Center',
    attendeeEmail: 'buyer@gmail.com',
    totalAmount: 1000000,
    discountAmount: 100000,
    finalAmount: 900000,
    currency: 'VND',
    quantity: 2,
    createdAt: '2026-11-20T10:00:00Z',
    confirmedAt: '2026-11-20T10:05:00Z',
    cancelledAt: null,
    paymentUrl: 'https://pay.example.com/secret',
    tickets: [
      {
        id: 't-1',
        ticketCode: 'SECRET-CODE-1',
        qrToken: 'SECRET-QR-1',
        ticketTypeName: 'VIP',
        status: 'ACTIVE',
        seatNumber: 'A1',
      },
      {
        id: 't-2',
        ticketCode: 'SECRET-CODE-2',
        ticketTypeName: 'Standard',
        status: 'ACTIVE',
        transferredAt: '2026-11-21T08:00:00Z',
        recipientName: 'Lan Tran',
        recipientEmailMasked: 'l***@gmail.com',
      },
    ],
  });

  assert.equal(vm.id, 'reg-123');
  assert.equal(vm.orderNumber, 'ORD-2026-0001');
  assert.equal(vm.status, 'CONFIRMED');
  assert.equal(vm.event.path, '/attendee/events/evt-9/tech-summit');
  assert.equal(vm.event.title, 'Tech Summit 2026');
  assert.equal(vm.amounts.finalAmount, 900000);
  assert.equal(vm.amounts.totalAmount, 1000000);
  assert.equal(vm.amounts.discountAmount, 100000);
  assert.equal(vm.amounts.quantity, 2);
  assert.equal(vm.timestamps.createdAt, '2026-11-20T10:00:00Z');
  assert.equal(vm.timestamps.confirmedAt, '2026-11-20T10:05:00Z');
  assert.equal(vm.timestamps.cancelledAt, null);
  assert.equal(vm.ticketsPath, '/attendee/tickets?registrationId=reg-123');

  assert.equal(vm.tickets.length, 2);
  assert.equal('ticketCode' in vm.tickets[0], false);
  assert.equal('qrToken' in vm.tickets[0], false);
  assert.equal('paymentUrl' in vm, false);

  assert.deepEqual(vm.tickets[0].transfer, {
    isTransferred: false,
    recipientName: null,
    recipientEmailMasked: null,
    transferredAt: null,
  });

  assert.deepEqual(vm.tickets[1].transfer, {
    isTransferred: true,
    recipientName: 'Lan Tran',
    recipientEmailMasked: 'l***@gmail.com',
    transferredAt: '2026-11-21T08:00:00Z',
  });
});

test('buildOrderDetailViewModel masks holderEmail when holder differs from buyer and recipientEmailMasked is absent', () => {
  const vm = buildOrderDetailViewModel({
    id: 'reg-456',
    status: 'CONFIRMED',
    attendeeEmail: 'owner@gmail.com',
    tickets: [
      {
        id: 't-3',
        ticketTypeName: 'Early Bird',
        status: 'USED',
        holderName: 'Minh Le',
        holderEmail: 'minh.le@yahoo.com',
      },
    ],
  });

  assert.deepEqual(vm.tickets[0].transfer, {
    isTransferred: true,
    recipientName: 'Minh Le',
    recipientEmailMasked: 'm***@yahoo.com',
    transferredAt: null,
  });
});

test('buildOrderDetailViewModel returns null for missing registration and formats amounts/dates safely', () => {
  assert.equal(buildOrderDetailViewModel(null), null);
  assert.equal(buildOrderDetailViewModel({}), null);
  assert.equal(formatOrderAmount(null), '--');
  assert.equal(formatOrderDateTime('not-a-date'), '--');
  assert.notEqual(formatOrderAmount(250000, 'VND'), '--');
  assert.notEqual(formatOrderDateTime('2026-11-20T10:00:00Z'), '--');
});
