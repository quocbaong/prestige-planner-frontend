import { describe, it } from 'node:test';
import assert from 'node:assert';
import { bookingReturnPath } from './booking.js';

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
