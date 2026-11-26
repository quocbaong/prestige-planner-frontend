import { describe, it } from 'node:test';
import assert from 'node:assert';
import { bookingReturnPath, resolvePayosReturn } from './booking.js';

describe('bookingReturnPath', () => {
  it('accepts virtual waiting room path /events/:id/room', () => {
    assert.strictEqual(
      bookingReturnPath('/events/123e4567-e89b-12d3-a456-426614174000/room'),
      '/events/123e4567-e89b-12d3-a456-426614174000/room'
    );
  });

  it('accepts virtual waiting room path with query parameters', () => {
    assert.strictEqual(
      bookingReturnPath('/events/evt-123/room?email=test%40example.com'),
      '/events/evt-123/room?email=test%40example.com'
    );
  });

  it('accepts event detail and tickets path', () => {
    assert.strictEqual(
      bookingReturnPath('/events/evt-123/tech-conference'),
      '/events/evt-123/tech-conference'
    );
    assert.strictEqual(bookingReturnPath('/attendee/tickets'), '/attendee/tickets');
  });

  it('rejects invalid or non-string paths', () => {
    assert.strictEqual(bookingReturnPath(null), null);
    assert.strictEqual(bookingReturnPath('/admin/dashboard'), null);
  });
});

describe('resolvePayosReturn', () => {
  it('resolves success with an id', () => {
    const result = resolvePayosReturn(
      new URLSearchParams('status=success&registrationId=reg-123&eventId=evt-1&cancel=false&status=PAID')
    );
    assert.deepStrictEqual(result, {
      targetPath: '/checkout/reg-123',
      payosReturn: 'success',
      found: true,
    });
  });

  it('resolves cancel with an id', () => {
    const result = resolvePayosReturn(
      new URLSearchParams('status=cancel&registrationId=reg-456&eventId=evt-1')
    );
    assert.deepStrictEqual(result, {
      targetPath: '/checkout/reg-456',
      payosReturn: 'cancel',
      found: true,
    });
  });

  it('treats PayOS cancel=true without our status as cancel', () => {
    const result = resolvePayosReturn(
      new URLSearchParams('registrationId=reg-789&cancel=true&orderCode=999')
    );
    assert.deepStrictEqual(result, {
      targetPath: '/checkout/reg-789',
      payosReturn: 'cancel',
      found: true,
    });
  });

  it('treats PayOS status=CANCELLED as cancel', () => {
    const result = resolvePayosReturn(
      new URLSearchParams('registrationId=reg-789&status=CANCELLED')
    );
    assert.deepStrictEqual(result, {
      targetPath: '/checkout/reg-789',
      payosReturn: 'cancel',
      found: true,
    });
  });

  it('prefers URL id over a different sessionStorage id', () => {
    const result = resolvePayosReturn(
      new URLSearchParams('status=success&registrationId=url-reg-id'),
      { fallbackId: 'stale-session-reg-id' }
    );
    assert.deepStrictEqual(result, {
      targetPath: '/checkout/url-reg-id',
      payosReturn: 'success',
      found: true,
    });
  });

  it('falls back to sessionStorage id when URL id is missing', () => {
    const result = resolvePayosReturn(
      new URLSearchParams('status=success'),
      { fallbackId: 'session-reg-id' }
    );
    assert.deepStrictEqual(result, {
      targetPath: '/checkout/session-reg-id',
      payosReturn: 'success',
      found: true,
    });
  });

  it('returns fallback path when no id is present at all', () => {
    const result = resolvePayosReturn(new URLSearchParams('status=success'));
    assert.deepStrictEqual(result, {
      targetPath: '/attendee/tickets',
      payosReturn: null,
      found: false,
    });
  });

  it('supports service booking flow parameters', () => {
    const opts = {
      idParam: 'bookingId',
      buildTargetPath: (id) => `/organizer/services/bookings/${encodeURIComponent(id)}/pay`,
      fallbackPath: '/organizer/services',
    };

    assert.deepStrictEqual(
      resolvePayosReturn(new URLSearchParams('status=success&bookingId=bk-42'), opts),
      {
        targetPath: '/organizer/services/bookings/bk-42/pay',
        payosReturn: 'success',
        found: true,
      }
    );

    assert.deepStrictEqual(
      resolvePayosReturn(new URLSearchParams('status=cancel'), opts),
      {
        targetPath: '/organizer/services',
        payosReturn: null,
        found: false,
      }
    );
  });
});
